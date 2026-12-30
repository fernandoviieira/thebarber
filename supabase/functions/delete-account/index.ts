// Exclusão da própria conta (LGPD, art. 18). Ordem:
//   1. dono de barbearia não exclui por aqui (o encerramento passa pelo suporte);
//   2. cancela no Stripe a assinatura do clube, para não continuar cobrando;
//   3. delete_account_data anonimiza/desvincula agendamentos;
//   4. apaga o usuário do auth (perfil, lista de espera e clube saem em cascata).
import { requireUser, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';
import { errorText, logOps } from '../_shared/ops.ts';

// O app completa a mensagem com o e-mail de suporte (lib/legal.ts)
const OWNER_MESSAGE =
  'Você é dono de uma barbearia. Para encerrar a barbearia e excluir a conta, fale com o suporte.';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    if (body.confirm !== 'EXCLUIR') throw new HttpError(400, 'Confirmação ausente');

    const { count: owned, error: ownerError } = await supabaseAdmin
      .from('barbershops')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', user.id);
    if (ownerError) throw new Error(`barbershops: ${ownerError.message}`);
    if ((owned ?? 0) > 0) throw new HttpError(409, OWNER_MESSAGE);

    const { data: subs, error: subsError } = await supabaseAdmin
      .from('club_subscriptions')
      .select('stripe_subscription_id, status')
      .eq('customer_id', user.id);
    if (subsError) throw new Error(`club_subscriptions: ${subsError.message}`);

    for (const sub of subs ?? []) {
      if (!sub.stripe_subscription_id) continue;
      try {
        await stripe.subscriptions.cancel(sub.stripe_subscription_id);
      } catch (err) {
        // Já cancelada no Stripe: segue; qualquer outra falha interrompe antes de apagar algo
        const code = (err as { code?: string }).code;
        if (code !== 'resource_missing') {
          console.error('Falha ao cancelar assinatura do clube', sub.stripe_subscription_id, err);
          throw new HttpError(502, 'Não foi possível cancelar sua assinatura do clube. Tente de novo ou fale com a barbearia.');
        }
      }
    }

    const { data: result, error: dataError } = await supabaseAdmin.rpc('delete_account_data', { p_user: user.id });
    if (dataError) throw new Error(`delete_account_data: ${dataError.message}`);
    if (result === 'owner') throw new HttpError(409, OWNER_MESSAGE);

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);
    if (deleteError) throw new Error(`auth.admin.deleteUser: ${deleteError.message}`);

    return json(req, { deleted: true });
  } catch (err) {
    if (!(err instanceof HttpError) || err.status >= 500) {
      await logOps('delete-account', `Falha ao excluir conta: ${errorText(err)}`);
    }
    return errorResponse(req, err, 'Erro ao excluir a conta');
  }
});
