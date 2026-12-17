// Checkout da licença BarberPro (assinatura da barbearia).
import { requireShopAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString, trustedOrigin } from '../_shared/http.ts';
import { LICENSE_PLANS, stripe } from '../_shared/stripe.ts';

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

    // Só preços de licença: impede assinar a barbearia com um preço de plano clube (ou qualquer outro)
    if (!LICENSE_PLANS[priceId]) throw new HttpError(400, 'Plano inválido');

    const price = await stripe.prices.retrieve(priceId);
    const isRecurring = price.type === 'recurring';

    // Reaproveita o customer existente (evita duplicatas)
    const existing = await stripe.customers.list({ email: user.email, limit: 1 });
    const customer = existing.data[0]
      ?? await stripe.customers.create({ email: user.email, metadata: { barbershopId } });

    const origin = trustedOrigin(req);

    const session = await stripe.checkout.sessions.create({
      customer: customer.id,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: isRecurring ? 'subscription' : 'payment',
      // Parcelamento só existe no modo 'payment'
      ...(!isRecurring && {
        payment_method_options: { card: { installments: { enabled: true } } },
      }),
      success_url: `${origin}/admin/${barbershopId}?success=true`,
      cancel_url: `${origin}/admin/${barbershopId}?canceled=true`,
      metadata: { barbershopId },
      ...(isRecurring && { subscription_data: { metadata: { barbershopId } } }),
    });

    return json(req, { url: session.url });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao processar checkout');
  }
});
