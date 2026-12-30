// Envio de mensagens pela Evolution API e formatação comum às notificações.

/** Remove não-dígitos e garante o DDI 55. */
export const formatWhatsappNumber = (num: string | null | undefined): string | null => {
  if (!num) return null;
  let clean = num.replace(/\D/g, '');
  if (!clean.startsWith('55') && clean.length >= 10) clean = `55${clean}`;
  return clean.length >= 12 ? clean : null;
};

export const formatDate = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
};

export const brl = (value: unknown) => `R$ ${(Number(value) || 0).toFixed(2).replace('.', ',')}`;

export async function sendText(number: string, text: string) {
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
    const detail = (await res.text()).slice(0, 300);
    console.error('❌ Erro Evolution API:', res.status, detail);
    return { ok: false, status: res.status, detail };
  }
  return { ok: true as const };
}
