// Webhook do Stripe: mantém barbershops (licença) e club_subscriptions (clube) em dia.
//
// Eventos tratados (habilite-os no endpoint do Stripe):
//   checkout.session.completed, checkout.session.async_payment_succeeded,
//   invoice.paid (ou invoice.payment_succeeded), invoice.payment_failed,
//   customer.subscription.updated, customer.subscription.deleted
//
// Respostas: 400 só para assinatura inválida; erro interno = 500 (o Stripe reenvia).
// Todos os handlers são idempotentes: o Stripe pode entregar o mesmo evento mais de uma vez.
import { supabaseAdmin } from '../_shared/auth.ts';
import { LICENSE_PLANS, Stripe, stripe } from '../_shared/stripe.ts';
import { errorText, logOps } from '../_shared/ops.ts';

// past_due: o Stripe ainda está tentando cobrar; o acesso segue até o fim do período
const ACTIVE_STATUSES = new Set<Stripe.Subscription.Status>(['active', 'trialing', 'past_due']);

type Meta = Record<string, string | undefined>;

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);

/** Preço de plano do clube (produto criado por create-club-plan) */
async function isClubPrice(price: Stripe.Price): Promise<boolean> {
  const productId = idOf(price.product as string | { id: string });
  if (!productId) return false;
  const product = await stripe.products.retrieve(productId);
  return !!product.metadata?.barbershop_id;
}

/** Aplica o estado atual de uma assinatura do Stripe no banco. */
async function syncSubscription(sub: Stripe.Subscription, extraMeta: Meta = {}) {
  const meta: Meta = { ...sub.metadata, ...extraMeta };
  const price = sub.items.data[0]?.price;
  const periodEnd = new Date(sub.current_period_end * 1000).toISOString();
  const active = ACTIVE_STATUSES.has(sub.status);

  // ---- Clube de assinatura (cliente final) ----
  if (meta.type === 'club_member') {
    const { customerId, barbershopId, planId } = meta;
    if (!customerId || !barbershopId || !planId) {
      // Metadata incompleto: só dá para atualizar o status da linha já existente
      const { error } = await supabaseAdmin
        .from('club_subscriptions')
        .update({ status: active ? 'active' : 'inactive', current_period_end: periodEnd })
        .eq('stripe_subscription_id', sub.id);
      if (error) throw error;
      return;
    }
    // Conta excluída pelo próprio cliente (delete-account): não há mais o que atualizar
    const { data: profile } = await supabaseAdmin.from('profiles').select('id').eq('id', customerId).maybeSingle();
    if (!profile) {
      console.log(`ℹ️ Assinatura ${sub.id} de conta excluída (${customerId}): ignorada.`);
      return;
    }

    const { error } = await supabaseAdmin.from('club_subscriptions').upsert({
      customer_id: customerId,
      barbershop_id: barbershopId,
      plan_id: planId,
      status: active ? 'active' : 'inactive',
      current_period_end: periodEnd,
      cancel_at_period_end: sub.cancel_at_period_end,
      stripe_subscription_id: sub.id,
    }, { onConflict: 'customer_id' });
    if (error) throw error;
    return;
  }

  // ---- Licença da barbearia ----
  const plan = price ? LICENSE_PLANS[price.id] : undefined;
  if (!plan && price && await isClubPrice(price)) {
    console.error(`❌ Preço ${price.id} é de plano clube; licença não alterada (assinatura ${sub.id}).`);
    return;
  }

  const update = {
    subscription_status: active ? 'active' : 'canceled',
    expires_at: periodEnd,
    subscription_id: sub.id,
    stripe_customer_id: idOf(sub.customer as string | { id: string }),
    current_plan: active ? (plan?.name ?? 'Plano Profissional') : null,
  };

  // Sem barbershopId no metadata (assinaturas antigas): localiza pela própria assinatura
  const query = supabaseAdmin.from('barbershops').update(update);
  const { data, error } = meta.barbershopId
    ? await query.eq('id', meta.barbershopId).select('id')
    : await query.eq('subscription_id', sub.id).select('id');
  if (error) throw error;
  if (!data?.length) {
    console.error(`❌ Nenhuma barbearia encontrada para a assinatura ${sub.id}`);
    await logOps('stripe-webhook', `Pagamento sem barbearia correspondente (assinatura ${sub.id})`, {
      subscription_id: sub.id, barbershop_id: meta.barbershopId ?? null, status: sub.status,
    });
  }
}

/** Licença paga à vista/parcelada (checkout em modo 'payment', sem assinatura). */
async function applyOneTimeLicense(session: Stripe.Checkout.Session) {
  const barbershopId = session.metadata?.barbershopId;
  if (!barbershopId) {
    console.error(`❌ Checkout ${session.id} sem barbershopId no metadata`);
    return;
  }

  const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 5 });
  const priceId = items.data[0]?.price?.id;
  const plan = priceId ? LICENSE_PLANS[priceId] : undefined;
  if (!plan) {
    console.error(`❌ Checkout ${session.id}: preço ${priceId} não é um plano de licença`);
    await logOps('stripe-webhook', `Pagamento com preço desconhecido (${priceId}): licença não aplicada`, {
      session_id: session.id, barbershop_id: barbershopId, price_id: priceId,
    });
    return;
  }

  const { data: shop, error: readError } = await supabaseAdmin
    .from('barbershops')
    .select('expires_at, subscription_id')
    .eq('id', barbershopId)
    .maybeSingle();
  if (readError) throw readError;
  if (!shop) {
    console.error(`❌ Barbearia ${barbershopId} não encontrada (checkout ${session.id})`);
    return;
  }

  // Idempotência: este checkout já foi aplicado
  if (shop.subscription_id === session.id) return;

  // Soma a partir do vencimento atual, se ainda estiver no futuro
  const now = new Date();
  const base = shop.expires_at && new Date(shop.expires_at) > now ? new Date(shop.expires_at) : now;
  base.setMonth(base.getMonth() + plan.months);

  const { error } = await supabaseAdmin
    .from('barbershops')
    .update({
      subscription_status: 'active',
      expires_at: base.toISOString(),
      subscription_id: session.id, // guarda o checkout aplicado (idempotência)
      stripe_customer_id: idOf(session.customer as string | { id: string } | null),
      current_plan: plan.name,
    })
    .eq('id', barbershopId);
  if (error) throw error;
}

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session;
      const subscriptionId = idOf(session.subscription as string | { id: string } | null);
      if (subscriptionId) {
        const sub = await stripe.subscriptions.retrieve(subscriptionId);
        await syncSubscription(sub, (session.metadata ?? {}) as Meta);
      } else if (session.mode === 'payment' && session.payment_status === 'paid') {
        await applyOneTimeLicense(session);
      }
      // payment_status 'unpaid' (boleto/pix pendente): espera o async_payment_succeeded
      return;
    }

    // O endpoint de produção envia invoice.paid; os dois significam "fatura paga" (renovação)
    case 'invoice.paid':
    case 'invoice.payment_succeeded': {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = idOf(invoice.subscription as string | { id: string } | null);
      if (subscriptionId) await syncSubscription(await stripe.subscriptions.retrieve(subscriptionId));
      return;
    }

    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(event.data.object as Stripe.Subscription);
      return;

    case 'invoice.payment_failed': {
      // Cobrança recorrente recusada: o Stripe tenta de novo; o painel mostra para você cobrar
      const invoice = event.data.object as Stripe.Invoice;
      await logOps('stripe-webhook', 'Cobrança recusada no cartão', {
        invoice_id: invoice.id,
        subscription_id: idOf(invoice.subscription as string | { id: string } | null),
        customer_email: invoice.customer_email,
        attempt: invoice.attempt_count,
        amount: invoice.amount_due / 100,
      }, 'warning');
      return;
    }
  }
}

Deno.serve(async (req) => {
  const signature = req.headers.get('stripe-signature');
  if (!signature) return new Response('Missing signature', { status: 400 });

  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!webhookSecret) {
    console.error('❌ STRIPE_WEBHOOK_SECRET não configurado.');
    return new Response('Webhook secret not configured', { status: 500 });
  }

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, webhookSecret);
  } catch {
    return new Response('Invalid signature', { status: 400 });
  }

  try {
    await handleEvent(event);
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error(`❌ Erro ao processar ${event.type} (${event.id}):`, err instanceof Error ? err.message : err);
    await logOps('stripe-webhook', `Erro ao processar ${event.type}: ${errorText(err)}`, { event_id: event.id, type: event.type });
    return new Response('Webhook processing error', { status: 500 });
  }
});
