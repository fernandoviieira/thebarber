// Notificações de WhatsApp (Evolution API) para agendamentos.
// O cliente envia só { appointmentId, type }: números e texto são montados aqui,
// a partir do banco, para a função não virar um relay de spam.
import { isShopAdmin, requireUser, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson, requireString } from '../_shared/http.ts';

type NotificationType = 'created' | 'cancelled';

/** Remove não-dígitos e garante o DDI 55. */
const formatWhatsappNumber = (num: string | null | undefined): string | null => {
  if (!num) return null;
  let clean = num.replace(/\D/g, '');
  if (!clean.startsWith('55') && clean.length >= 10) clean = `55${clean}`;
  return clean.length >= 12 ? clean : null;
};

const formatDate = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
};

const brl = (value: unknown) => `R$ ${(Number(value) || 0).toFixed(2).replace('.', ',')}`;

async function sendText(number: string, text: string) {
  const url = Deno.env.get('EVOLUTION_URL');
  const instance = Deno.env.get('EVOLUTION_INSTANCE');
  const apiKey = Deno.env.get('EVOLUTION_API_KEY');
  if (!url || !instance || !apiKey) throw new Error('Configurações da Evolution API ausentes');

  const res = await fetch(`${url}/message/sendText/${instance}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: apiKey },
    body: JSON.stringify({ number, text }),
  });
  if (!res.ok) {
    console.error('❌ Erro Evolution API:', res.status, await res.text());
    return { ok: false };
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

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

    const [client, shopResult] = await Promise.all([
      clientNumber ? sendText(clientNumber, clientMessage) : Promise.resolve(null),
      shopNumber ? sendText(shopNumber, shopMessage) : Promise.resolve(null),
    ]);

    return json(req, { client, shop: shopResult });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao enviar notificação');
  }
});
