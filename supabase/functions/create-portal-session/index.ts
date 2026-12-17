// Portal de cobrança Stripe da barbearia (cartão, faturas, cancelamento).
import { requireShopAdmin, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString, trustedOrigin } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const body = await readJson(req);
    const barbershopId = requireString(body.barbershopId, 'barbershopId');

    // Só o dono da barbearia acessa o portal de cobrança dela
    await requireShopAdmin(req, barbershopId);

    const { data: barbershop, error } = await supabaseAdmin
      .from('barbershops')
      .select('stripe_customer_id')
      .eq('id', barbershopId)
      .single();

    if (error || !barbershop?.stripe_customer_id) {
      throw new HttpError(404, 'Cliente Stripe não encontrado para esta barbearia.');
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: barbershop.stripe_customer_id,
      return_url: `${trustedOrigin(req)}/billing`,
    });

    return json(req, { url: session.url });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao criar sessão do portal');
  }
});
