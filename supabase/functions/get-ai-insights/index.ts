// Insight rápido da "Sarah" (Gemini) sobre os números do dashboard.
// Uma análise por barbearia por dia: a de hoje fica salva em public.ai_insights e é devolvida
// de novo a quem pedir, sem gastar a cota do Gemini.
import { GoogleGenerativeAI } from 'https://esm.sh/@google/generative-ai@0.1.0';
import { requireShopAdmin, supabaseAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson } from '../_shared/http.ts';

const MAX_PAYLOAD_CHARS = 5000;
// A linha reservada sem texto há mais que isso é de uma chamada que morreu no meio
const STALE_CLAIM_MS = 2 * 60 * 1000;

/** Data de hoje em Brasília (YYYY-MM-DD). */
function todayInBrasilia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const { barbershopId, ...metrics } = await readJson(req);

    // Só o dono da barbearia consome a cota de IA
    await requireShopAdmin(req, barbershopId);

    const data = JSON.stringify(metrics);
    if (data.length > MAX_PAYLOAD_CHARS) throw new HttpError(413, 'Dados grandes demais para análise');

    const day = todayInBrasilia();
    const key = { barbershop_id: barbershopId as string, day };

    const { data: existing, error: readError } = await supabaseAdmin
      .from('ai_insights')
      .select('insight, created_at')
      .match(key)
      .maybeSingle();
    if (readError) throw new Error(`ai_insights: ${readError.message}`);

    if (existing?.insight) {
      return json(req, { insight: existing.insight, cached: true, generatedAt: existing.created_at });
    }
    if (existing) {
      // Outra chamada está gerando agora; se ficou presa, libera para esta
      if (Date.now() - new Date(existing.created_at).getTime() < STALE_CLAIM_MS) {
        throw new HttpError(409, 'A análise de hoje já está sendo gerada. Tente de novo em instantes.');
      }
      await supabaseAdmin.from('ai_insights').delete().match(key).is('insight', null);
    }

    // Reserva o dia: só uma chamada passa daqui, mesmo com cliques simultâneos
    const { error: claimError } = await supabaseAdmin.from('ai_insights').insert(key);
    if (claimError) {
      if (claimError.code === '23505') {
        throw new HttpError(409, 'A análise de hoje já está sendo gerada. Tente de novo em instantes.');
      }
      throw new Error(`ai_insights: ${claimError.message}`);
    }

    try {
      const apiKey = Deno.env.get('GEMINI_API_KEY');
      if (!apiKey) throw new Error('GEMINI_API_KEY não configurada');

      const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: 'gemini-2.5-flash' });

      const prompt = `
        Você é a Sarah, assistente de IA de uma barbearia.
        Analise estes dados e dê um insight rápido e motivador (máximo 3 frases).
        Dados: ${data}
      `;

      const result = await model.generateContent(prompt);
      const insight = result.response.text();

      const { data: saved } = await supabaseAdmin
        .from('ai_insights')
        .update({ insight })
        .match(key)
        .select('created_at')
        .maybeSingle();

      return json(req, { insight, cached: false, generatedAt: saved?.created_at ?? new Date().toISOString() });
    } catch (err) {
      // Falhou antes de ter análise: libera o dia para tentar de novo
      await supabaseAdmin.from('ai_insights').delete().match(key).is('insight', null);
      throw err;
    }
  } catch (err) {
    return errorResponse(req, err, 'Erro ao gerar insight');
  }
});
