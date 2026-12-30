// Checkout da licença BarberPro (assinatura da barbearia).
import { requireShopAdmin, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString, trustedOrigin } from '../_shared/http.ts';
import { ACTIVE_SUBSCRIPTION_STATUSES, LICENSE_PLANS, stripe } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const body = await readJson(req);
    const barbershopId = requireString(body.barbershopId, 'barbershopId');
    const priceId = requireString(body.priceId, 'priceId');

    // Só o dono da barbearia pode iniciar o checkout dela
    const user = await requireShopAdmin(req, barbershopId);
    if (!user.email) throw new HttpError(400, 'Usuário sem e-mail cadastrado');

    // Só preços de licença à venda: impede usar preço de clube, de teste ou antigo
    const plan = LICENSE_PLANS[priceId];
    if (!plan?.sellable) throw new HttpError(400, 'Plano inválido');

    // Assinatura recorrente ainda valendo: uma segunda compra cobraria em dobro
    const { data: current } = await supabaseAdmin
      .from('barbershops')
      .select('subscription_id')
      .eq('id', barbershopId)
      .maybeSingle();
    if (current?.subscription_id?.startsWith('sub_')) {
      try {
        const sub = await stripe.subscriptions.retrieve(current.subscription_id);
        if (ACTIVE_SUBSCRIPTION_STATUSES.has(sub.status) && !sub.cancel_at_period_end) {
          throw new HttpError(409, 'Você já tem uma assinatura ativa. Para trocar de plano, cartão ou cancelar, use "Gerenciar assinatura".');
        }
      } catch (err) {
        if (err instanceof HttpError) throw err;
        // assinatura não encontrada no Stripe: segue para um checkout novo
      }
    }

    // Preço de fundador: só enquanto houver vaga entre as 10 primeiras barbearias
    if (plan.founder) {
      const { data: left, error: slotsError } = await supabaseAdmin.rpc('founder_slots_left');
      if (slotsError) throw slotsError;
      if ((left ?? 0) <= 0) throw new HttpError(409, 'As vagas de fundador acabaram. Escolha um dos outros planos.');
    }

    const price = await stripe.prices.retrieve(priceId);
    const isRecurring = price.type === 'recurring';

    // Reaproveita o customer existente (evita duplicatas)
    const existing = await stripe.customers.list({ email: user.email, limit: 1 });
    const customer = existing.data[0]
      ?? await stripe.customers.create({ email: user.email, metadata: { barbershopId } });

    const origin = trustedOrigin(req);

    // Volta para a tela de assinatura da própria barbearia, que confirma o pagamento
    const { data: shop } = await supabaseAdmin.from('barbershops').select('slug').eq('id', barbershopId).maybeSingle();
    const billingPath = shop?.slug ? `/${shop.slug}/admin/billing` : '/billing';

    const session = await stripe.checkout.sessions.create({
      customer: customer.id,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: isRecurring ? 'subscription' : 'payment',
      // Parcelamento só existe no modo 'payment'
      ...(!isRecurring && {
        payment_method_options: { card: { installments: { enabled: true } } },
      }),
      success_url: `${origin}${billingPath}?checkout=success`,
      cancel_url: `${origin}${billingPath}?checkout=canceled`,
      metadata: { barbershopId },
      ...(isRecurring && { subscription_data: { metadata: { barbershopId } } }),
    });

    return json(req, { url: session.url });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao processar checkout');
  }
});
