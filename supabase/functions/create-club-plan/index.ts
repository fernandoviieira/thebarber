// Cria (POST) ou desativa (DELETE) o produto/preço Stripe de um plano do clube.
import { requireShopAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    if (req.method === 'DELETE') {
      const body = await readJson(req);
      const productId = requireString(body.productId, 'productId');

      // O dono é descoberto pelo próprio produto, não pelo que o cliente envia
      const product = await stripe.products.retrieve(productId);
      const ownerShopId = product.metadata?.barbershop_id;
      if (!ownerShopId) throw new HttpError(403, 'Produto não pertence a um plano de clube');

      await requireShopAdmin(req, ownerShopId);

      await stripe.products.update(productId, { active: false });
      return json(req, { success: true, id: productId });
    }

    if (req.method === 'POST') {
      const body = await readJson(req);
      const barbershopId = requireString(body.barbershopId, 'barbershopId');
      const name = requireString(body.name, 'name');
      const description = typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : undefined;
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'Valor inválido');

      await requireShopAdmin(req, barbershopId);

      const product = await stripe.products.create({
        name,
        description,
        metadata: { barbershop_id: barbershopId },
      });
      const price = await stripe.prices.create({
        product: product.id,
        unit_amount: Math.round(amount * 100),
        currency: 'brl',
        recurring: { interval: 'month' },
      });

      return json(req, { priceId: price.id, productId: product.id });
    }

    return json(req, { error: 'Method not allowed' }, 405);
  } catch (err) {
    return errorResponse(req, err, 'Erro ao processar operação');
  }
});
