// Helpers HTTP compartilhados pelas edge functions (CORS, respostas JSON, erros).

// FRONTEND_URL aceita uma ou mais origens separadas por vírgula.
const ALLOWED_ORIGINS = (Deno.env.get('FRONTEND_URL') ?? 'https://thebarber-delta.vercel.app')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Origem da requisição se estiver na allowlist; senão a origem principal. */
export function trustedOrigin(req: Request): string {
  const origin = req.headers.get('origin') ?? '';
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
}

/** Só aceita URLs de redirecionamento que apontem para o próprio frontend. */
export function safeRedirectUrl(req: Request, url: unknown, fallbackPath = '/'): string {
  if (typeof url === 'string') {
    try {
      const parsed = new URL(url);
      if (ALLOWED_ORIGINS.includes(parsed.origin)) return parsed.toString();
    } catch {
      // URL inválida: cai no fallback
    }
  }
  return `${trustedOrigin(req)}${fallbackPath}`;
}

export function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': trustedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform',
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Vary': 'Origin',
  };
}

export function preflight(req: Request): Response | null {
  return req.method === 'OPTIONS' ? new Response('ok', { headers: corsHeaders(req) }) : null;
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
  });
}

/** Converte qualquer erro em resposta; só HttpError expõe a mensagem ao cliente. */
export function errorResponse(req: Request, err: unknown, fallbackMessage: string): Response {
  if (err instanceof HttpError) {
    return json(req, { error: err.message }, err.status);
  }
  console.error(fallbackMessage, err instanceof Error ? err.message : err);
  return json(req, { error: fallbackMessage }, 500);
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === 'object') return body as Record<string, unknown>;
  } catch {
    // corpo vazio ou inválido
  }
  throw new HttpError(400, 'Corpo da requisição inválido');
}

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `Campo obrigatório: ${field}`);
  }
  return value.trim();
}
