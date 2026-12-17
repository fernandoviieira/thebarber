// Insight rápido da "Sarah" (Gemini) sobre os números do dashboard.
import { GoogleGenerativeAI } from 'https://esm.sh/@google/generative-ai@0.1.0';
import { requireShopAdmin } from '../_shared/auth.ts';
import { errorResponse, HttpError, json, preflight, readJson } from '../_shared/http.ts';

const MAX_PAYLOAD_CHARS = 5000;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const { barbershopId, ...metrics } = await readJson(req);

    // Só o dono da barbearia consome a cota de IA
    await requireShopAdmin(req, barbershopId);

    const data = JSON.stringify(metrics);
    if (data.length > MAX_PAYLOAD_CHARS) throw new HttpError(413, 'Dados grandes demais para análise');

    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) throw new Error('GEMINI_API_KEY não configurada');

    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
      Você é a Sarah, assistente de IA de uma barbearia.
      Analise estes dados e dê um insight rápido e motivador (máximo 3 frases).
      Dados: ${data}
    `;

    const result = await model.generateContent(prompt);
    return json(req, { insight: result.response.text() });
  } catch (err) {
    return errorResponse(req, err, 'Erro ao gerar insight');
  }
});
