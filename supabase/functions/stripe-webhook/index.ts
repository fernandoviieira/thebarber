import { supabaseAdmin } from '../_shared/auth.ts'
import { LICENSE_PLANS, stripe } from '../_shared/stripe.ts'

Deno.serve(async (req) => {
  const signature = req.headers.get('stripe-signature');

  if (!signature) {
    console.error("❌ Erro: Assinatura do Stripe ausente no cabeçalho.");
    return new Response('Missing signature', { status: 400 });
  }

  try {
    const body = await req.text();
    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

    if (!webhookSecret) {
      console.error("❌ STRIPE_WEBHOOK_SECRET não configurado.");
      return new Response('Webhook secret not configured', { status: 500 });
    }

    const event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      webhookSecret
    );

    const dataObject = event.data.object as any;

    // 1. LÓGICA DE PAGAMENTO BEM-SUCEDIDO
    if (event.type === 'checkout.session.completed' || event.type === 'invoice.payment_succeeded') {

      const subscriptionId = dataObject.subscription || (dataObject.object === 'subscription' ? dataObject.id : null);
      if (!subscriptionId || typeof subscriptionId !== 'string') {
        console.warn("⚠️ Aviso: Evento recebido sem um ID de assinatura válido.");
        return new Response(JSON.stringify({ received: true, note: "Sem ID de sub" }), { status: 200 });
      }

      // Buscamos a assinatura no Stripe para garantir que temos o metadata atualizado
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      const expiryDate = new Date(subscription.current_period_end * 1000).toISOString();

      // ✅ IDENTIFICAR O NOME DO PLANO BASEADO NO PRICE ID DA ASSINATURA
      const priceId = subscription.items.data[0].price.id;
      const planFriendlyName = LICENSE_PLANS[priceId] || 'Plano Profissional';

      // Combinamos metadados do objeto de dados e da assinatura
      const metadata = {
        ...subscription.metadata,
        ...dataObject.metadata
      };

      const isClubMember = metadata.type === 'club_member';

      if (isClubMember) {
        const { customerId, barbershopId, planId } = metadata;
        const { error: clubError } = await supabaseAdmin
          .from('club_subscriptions')
          .upsert({
            customer_id: customerId,
            barbershop_id: barbershopId,
            plan_id: planId,
            status: 'active',
            current_period_end: expiryDate,
            stripe_subscription_id: subscriptionId,
          }, { onConflict: 'customer_id' });

        if (clubError) {
          console.error("❌ Erro ao inserir club_subscription:", clubError.message);
          throw clubError;
        }
      } else {
        const barbershopId = metadata.barbershopId;

        // Preço de plano clube (produto com barbershop_id) nunca ativa a licença da barbearia
        const productId = subscription.items.data[0].price.product;
        const isClubPrice = !LICENSE_PLANS[priceId] && typeof productId === 'string'
          && !!(await stripe.products.retrieve(productId)).metadata?.barbershop_id;

        if (isClubPrice) {
          console.error(`❌ Preço ${priceId} é de plano clube; licença não ativada (barbearia ${barbershopId}).`);
        } else if (!barbershopId) {
          console.error("❌ ERRO CRÍTICO: 'barbershopId' não encontrado nos metadados!");
        } else {
          const { data, error: shopError } = await supabaseAdmin
            .from('barbershops')
            .update({
              subscription_status: 'active',
              expires_at: expiryDate,
              subscription_id: subscriptionId,
              stripe_customer_id: dataObject.customer,
              current_plan: planFriendlyName // ✅ AGORA SALVA O NOME CORRETO NO BANCO
            })
            .eq('id', barbershopId)
            .select();

          if (shopError) {
            console.error("❌ Erro ao atualizar barbershops:", shopError.message);
            throw shopError;
          }
        }
      }
    }

    // 2. LÓGICA DE CANCELAMENTO
    if (event.type === 'customer.subscription.deleted') {
      const subId = dataObject.id;
      const { error: deleteError } = await Promise.all([
        supabaseAdmin
          .from('club_subscriptions')
          .update({ status: 'inactive' })
          .eq('stripe_subscription_id', subId),

        supabaseAdmin
          .from('barbershops')
          .update({
            subscription_status: 'canceled',
            current_plan: null // Opcional: limpa o plano ao cancelar
          })
          .eq('subscription_id', subId)
      ]).then(results => results.find(r => r.error) || { error: null });

      if (deleteError) {
        console.error("❌ Erro no processamento de cancelamento:", deleteError.message);
        throw deleteError;
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error(`❌ Erro Geral no Webhook`);
    return new Response(`Webhook Error`, { status: 400 });
  }
})