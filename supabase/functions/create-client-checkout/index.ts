// Checkout do cliente final para assinar um plano do clube de uma barbearia.
import { requireUser, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString, safeRedirectUrl } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const planId = requireString(body.planId, 'planId');

    // Preço e barbearia vêm do banco, nunca do cliente
    const { data: plan, error } = await supabaseAdmin
      .from('club_plans')
      .select('id, barbershop_id, stripe_price_id, is_active')
      .eq('id', planId)
      .maybeSingle();

    if (error || !plan || plan.is_active === false || !plan.stripe_price_id) {
      throw new HttpError(404, 'Plano não encontrado ou inativo');
    }

    const metadata = {
      type: 'club_member',
      customerId: user.id, // sempre o usuário logado
      planId: plan.id,
      barbershopId: plan.barbershop_id,
    };

    const session = await stripe.checkout.sessions.create({
      line_items: [{ price: plan.stripe_price_id, quantity: 1 }],
      mode: 'subscription',
      customer_email: user.email ?? undefined,
      success_url: safeRedirectUrl(req, body.successUrl),
      cancel_url: safeRedirectUrl(req, body.cancelUrl),
      metadata,
      subscription_data: { metadata },
    });

    return json(req, { url: session.url });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao processar checkout');
  }
});
