import { supabase } from './supabase';

/**
 * Envia erros do navegador para a tabela client_errors (RPC log_client_error).
 * Para ver: select * from client_errors order by created_at desc;
 */

const MAX_PER_PAGE_LOAD = 20;
let sent = 0;
let reporting = false;

// Ruído que não indica bug do app (extensões, avisos benignos do navegador)
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /AbortError/i,
  // sessão expirada ou encerrada em outro aparelho: o supabase-js desloga e o app volta para o login
  /Invalid Refresh Token|Refresh Token Not Found/i,
  // regras de negócio validadas no banco (mensagens para o usuário, não bugs)
  /entra em conflito com outro agendamento|acabou de ser reservado|Cancelamento pelo app|não possui mais créditos/i,
];

function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value === 'string') return new Error(value);
  try {
    return new Error(JSON.stringify(value));
  } catch {
    return new Error(String(value));
  }
}

export function reportError(value: unknown, context?: Record<string, unknown>): void {
  if (import.meta.env.DEV || typeof window === 'undefined') return;
  if (reporting || sent >= MAX_PER_PAGE_LOAD) return;

  const err = toError(value);
  const text = `${err.message}\n${err.stack ?? ''}`;
  if (IGNORED.some((re) => re.test(text))) return;
  // sem internet no aparelho: falha de rede esperada, não é bug
  if (navigator.onLine === false && /Failed to fetch|NetworkError|Load failed/i.test(text)) return;

  sent += 1;
  reporting = true;
  void supabase
    .rpc('log_client_error', {
      p_message: err.message || String(value),
      p_stack: err.stack,
      p_url: window.location.pathname + window.location.search,
      p_context: (context ?? null) as never,
      p_user_agent: navigator.userAgent,
      p_release: __APP_RELEASE__,
    })
    .then(
      () => { reporting = false; },
      () => { reporting = false; },
    );
}

/** Erro de carregamento de um pedaço do app (deploy novo enquanto a página estava aberta) */
export function isChunkLoadError(value: unknown): boolean {
  const msg = value instanceof Error ? value.message : String(value);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk .* failed/i.test(msg);
}

const RELOAD_KEY = 'chunk_reload_at';

/** Recarrega a página uma vez para pegar a versão nova; devolve false se já tentou há pouco */
export function reloadForNewVersion(): boolean {
  const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
  if (Date.now() - last < 60_000) return false;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
  return true;
}

export function installErrorReporting(): void {
  window.addEventListener('error', (event) => {
    reportError(event.error ?? event.message, { type: 'error', source: event.filename, line: event.lineno });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportError(event.reason, { type: 'unhandledrejection' });
  });

  // Pedaço do app que sumiu depois de um deploy: recarrega em vez de quebrar a tela
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault();
  });

  // Os catch do app registram com console.error: em produção isso também vira um registro
  if (!import.meta.env.DEV) {
    const original = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      original(...args);
      const err = args.find((a) => a instanceof Error);
      const message = args
        .map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })()))
        .join(' ')
        .slice(0, 1000);
      reportError(err ? Object.assign(new Error(message), { stack: err.stack }) : message, { type: 'console.error' });
    };
  }
}
