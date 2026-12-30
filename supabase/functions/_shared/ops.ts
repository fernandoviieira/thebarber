// Registro de falhas das edge functions em public.ops_events (aparece no painel /plataforma).
// Nunca lança: um problema ao registrar não pode derrubar a função que o chamou.
import { supabaseAdmin } from './auth.ts';

type Level = 'error' | 'warning' | 'info';

export async function logOps(
  source: string,
  message: string,
  context?: Record<string, unknown>,
  level: Level = 'error',
): Promise<void> {
  try {
    await supabaseAdmin.from('ops_events').insert({
      source,
      level,
      message: message.slice(0, 1000),
      context: context ?? null,
    });
    // Limpeza ocasional: guarda 60 dias
    if (Math.random() < 0.02) {
      await supabaseAdmin
        .from('ops_events')
        .delete()
        .lt('created_at', new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString());
    }
  } catch (err) {
    console.error('logOps falhou', err instanceof Error ? err.message : err);
  }
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
