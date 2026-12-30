// Notificações de WhatsApp (Evolution API) para agendamentos.
// O cliente envia só { appointmentId, type }: números e texto são montados aqui,
// a partir do banco, para a função não virar um relay de spam.
import { isShopAdmin, requireUser, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString } from '../_shared/http.ts';
import { brl, formatDate, formatWhatsappNumber, sendText } from '../_shared/whatsapp.ts';

type NotificationType = 'created' | 'cancelled';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  // Desligado enquanto o número estiver sendo bloqueado; vale também para versões antigas do app.
  // Para religar: secret APPOINTMENT_WHATSAPP_ENABLED=true (e a chave em lib/features.ts).
  if (Deno.env.get('APPOINTMENT_WHATSAPP_ENABLED') !== 'true') {
    return json(req, { skipped: 'disabled' });
  }

  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const appointmentId = requireString(body.appointmentId, 'appointmentId');
    const type = body.type as NotificationType;
    if (type !== 'created' && type !== 'cancelled') throw new HttpError(400, 'type inválido');

    const { data: app, error } = await supabaseAdmin
      .from('appointments')
      .select('id, user_id, barbershop_id, customer_name, customer_phone, service, barber, date, time, price, original_price, payment_method, status')
      .eq('id', appointmentId)
      .maybeSingle();

    if (error || !app) throw new HttpError(404, 'Agendamento não encontrado');

    // Só o próprio cliente do agendamento ou o dono da barbearia
    const allowed = app.user_id === user.id || await isShopAdmin(user.id, app.barbershop_id);
    if (!allowed) throw new HttpError(403, 'Sem permissão para este agendamento');

    // A notificação precisa bater com o estado real do agendamento
    if (type === 'cancelled' && app.status !== 'cancelado') {
      throw new HttpError(409, 'Agendamento não está cancelado');
    }
    if (type === 'created' && app.status === 'cancelado') {
      throw new HttpError(409, 'Agendamento cancelado');
    }

    // Cada agendamento recebe cada aviso uma vez só, com teto de avisos por hora na barbearia
    const { data: claim, error: claimError } = await supabaseAdmin.rpc('claim_whatsapp_notification', {
      p_appointment_id: app.id,
      p_type: type,
    });
    if (claimError) throw new Error(`claim_whatsapp_notification: ${claimError.message}`);
    if (claim === 'already_sent') return json(req, { skipped: 'already_sent' });
    if (claim === 'rate_limited') throw new HttpError(429, 'Limite de avisos por hora atingido nesta barbearia');
    if (claim !== 'ok') throw new HttpError(404, 'Agendamento não encontrado');

    const { data: shop } = await supabaseAdmin
      .from('barbershops')
      .select('phone')
      .eq('id', app.barbershop_id)
      .maybeSingle();

    const clientNumber = formatWhatsappNumber(app.customer_phone);
    const shopNumber = formatWhatsappNumber(shop?.phone);

    const details =
      `✂️ Serviço: ${app.service}\n` +
      `👨‍💼 Profissional: ${app.barber}\n` +
      `📅 Data: ${formatDate(app.date)}\n` +
      `🕐 Horário: ${app.time}\n`;

    let clientMessage: string;
    let shopMessage: string;

    if (type === 'created') {
      const payment = app.payment_method === 'plano'
        ? `🎟️ *Plano utilizado*\n💳 *Valor:* R$ 0,00 (Crédito do plano)`
        : `💰 *Valor:* ${brl(app.original_price ?? app.price)}`;

      clientMessage =
        `🔥 *AGENDAMENTO CONFIRMADO* 🔥\n\nOlá, ${app.customer_name}!\n\n${details}${payment}\n\n` +
        `_Mensagem automatica, por favor não responder._`;
      shopMessage =
        `🔔 *NOVO AGENDAMENTO!* 🔔\n\n👤 Cliente: ${app.customer_name}\n📞 Telefone: ${app.customer_phone}\n` +
        `${details}${payment}\n\n🚀 _Verifique seu painel BarbersPro!_`;
    } else {
      clientMessage = shopMessage =
        `🔔 *AGENDAMENTO CANCELADO* 🔔\n\n👤 *Cliente:* ${app.customer_name}\n📞 *Telefone:* ${app.customer_phone}\n` +
        `${details}\n❌ _O cliente cancelou este agendamento._`;
    }

    const [client, shopResult] = await Promise.allSettled([
      clientNumber ? sendText(clientNumber, clientMessage) : Promise.resolve(null),
      shopNumber ? sendText(shopNumber, shopMessage) : Promise.resolve(null),
    ]);

    const failure = [client, shopResult].find((r) => r.status === 'rejected');
    const sentAny = [client, shopResult].some((r) => r.status === 'fulfilled' && r.value !== null);
    if (failure && !sentAny) {
      // Nada saiu: libera a marca para a próxima tentativa poder enviar
      const column = type === 'created' ? 'notified_created_at' : 'notified_cancelled_at';
      await supabaseAdmin.from('appointments').update({ [column]: null }).eq('id', app.id);
      throw (failure as PromiseRejectedResult).reason;
    }

    const value = (r: PromiseSettledResult<unknown>) => (r.status === 'fulfilled' ? r.value : null);
    return json(req, { client: value(client), shop: value(shopResult) });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao enviar notificação');
  }
});
