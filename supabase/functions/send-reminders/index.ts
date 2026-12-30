// Lembrete de agendamento por WhatsApp.
// Chamada a cada 10 minutos pelo pg_cron (migração 20261218171000_schedule_reminders).
// Não usa JWT: a chamada é autenticada pelo segredo compartilhado CRON_SECRET (header x-cron-secret).
import { supabaseAdmin } from '../_shared/auth.ts';
import { formatDate, formatWhatsappNumber, sendText } from '../_shared/whatsapp.ts';
import { errorText, logOps } from '../_shared/ops.ts';

type DueReminder = {
  id: string;
  shop_name: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  service: string | null;
  barber: string | null;
  date: string;
  time: string;
};

/** Comparação em tempo constante, para o segredo não vazar por timing */
function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  const given = req.headers.get('x-cron-secret') ?? '';
  if (!secret || !safeEqual(given, secret)) return reply({ error: 'unauthorized' }, 401);

  const { data, error } = await supabaseAdmin.rpc('claim_due_reminders');
  if (error) {
    console.error('❌ claim_due_reminders:', error.message);
    await logOps('send-reminders', `claim_due_reminders falhou: ${error.message}`);
    return reply({ error: 'claim failed' }, 500);
  }

  const due = (data ?? []) as DueReminder[];
  let sent = 0;
  let skipped = 0;
  // Falhas de envio viram um registro só por execução (o painel mostra; número bloqueado aparece aqui)
  const failures: string[] = [];

  for (const app of due) {
    const number = formatWhatsappNumber(app.customer_phone);
    if (!number) { skipped++; continue; }

    const firstName = (app.customer_name ?? '').trim().split(/\s+/)[0] || 'cliente';
    const text =
      `⏰ *LEMBRETE DE HORÁRIO* ⏰\n\nOlá, ${firstName}! Passando para lembrar do seu horário` +
      `${app.shop_name ? ` na *${app.shop_name}*` : ''}:\n\n` +
      `✂️ Serviço: ${app.service ?? '-'}\n` +
      `👨‍💼 Profissional: ${app.barber ?? '-'}\n` +
      `📅 Data: ${formatDate(app.date)}\n` +
      `🕐 Horário: ${app.time}\n\n` +
      `Se não puder comparecer, cancele pelo app para liberar o horário.\n\n` +
      `_Mensagem automatica, por favor não responder._`;

    try {
      const res = await sendText(number, text);
      if (res.ok) sent++;
      else { skipped++; failures.push(`HTTP ${res.status}: ${res.detail}`); }
    } catch (err) {
      skipped++;
      failures.push(errorText(err));
      console.error('❌ Falha ao enviar lembrete', app.id, errorText(err));
    }
  }

  if (failures.length) {
    await logOps('send-reminders', `${failures.length} lembrete(s) não enviado(s) no WhatsApp`, { first_error: failures[0], due: due.length });
  }

  // Lista de espera: abriu vaga num dia que o cliente pediu
  const waitlist = await sendWaitlistOpenings();

  return reply({ due: due.length, sent, skipped, waitlist });
});

type WaitlistOpening = {
  id: string;
  shop_name: string | null;
  shop_slug: string | null;
  barber_name: string | null;
  customer_name: string | null;
  customer_phone: string;
  date: string;
};

async function sendWaitlistOpenings() {
  const { data, error } = await supabaseAdmin.rpc('claim_waitlist_openings');
  if (error) {
    console.error('❌ claim_waitlist_openings:', error.message);
    await logOps('send-reminders', `claim_waitlist_openings falhou: ${error.message}`);
    return { error: 'claim failed' };
  }

  const openings = (data ?? []) as WaitlistOpening[];
  const base = (Deno.env.get('FRONTEND_URL') ?? '').replace(/\/+$/, '');
  let sent = 0;
  const failures: string[] = [];

  for (const w of openings) {
    const number = formatWhatsappNumber(w.customer_phone);
    if (!number) continue;

    const firstName = (w.customer_name ?? '').trim().split(/\s+/)[0] || 'cliente';
    const link = base && w.shop_slug ? `\n\n👉 Agende agora: ${base}/${w.shop_slug}/agendar` : '';
    const text =
      `🔔 *ABRIU UM HORÁRIO!* 🔔\n\nOlá, ${firstName}! Você pediu para ser avisado:` +
      ` vagou um horário${w.shop_name ? ` na *${w.shop_name}*` : ''} em *${formatDate(w.date)}*` +
      `${w.barber_name ? ` com ${w.barber_name}` : ''}.\n\n` +
      `Corra, que quem agendar primeiro leva.${link}\n\n` +
      `_Mensagem automatica, por favor não responder._`;

    try {
      const res = await sendText(number, text);
      if (res.ok) sent++;
      else failures.push(`HTTP ${res.status}: ${res.detail}`);
    } catch (err) {
      failures.push(errorText(err));
      console.error('❌ Falha ao avisar lista de espera', w.id, errorText(err));
    }
  }

  if (failures.length) {
    await logOps('send-reminders', `${failures.length} aviso(s) de lista de espera não enviado(s)`, { first_error: failures[0] });
  }

  return { due: openings.length, sent };
}
