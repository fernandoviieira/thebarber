import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

/**
 * Diálogos do app no lugar de alert()/confirm() do navegador.
 *   await notify('Salvo!')                         -> aviso com botão OK
 *   if (await confirmDialog('Excluir?')) { ... }   -> true/false
 * O <DialogHost /> (montado em index.tsx) mostra um diálogo por vez, na ordem em que foram pedidos.
 */

type Tone = 'success' | 'error' | 'warning' | 'info';

interface DialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
}

interface DialogRequest extends DialogOptions {
  id: number;
  kind: 'alert' | 'confirm';
  message: string;
  resolve: (ok: boolean) => void;
}

let queue: DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => queue;

// O emoji do começo da mensagem (padrão antigo dos alerts) vira o tom e o ícone do diálogo
const LEADING_EMOJI: [RegExp, Tone][] = [
  [/^\s*(✅|🎉)\s*/u, 'success'],
  [/^\s*(❌|⛔|🚫)\s*/u, 'error'],
  [/^\s*(⚠️|⚠|🗑️|🗑)\s*/u, 'warning'],
  [/^\s*(ℹ️|ℹ|💡)\s*/u, 'info'],
];

function parseMessage(message: string, tone?: Tone): { text: string; tone: Tone } {
  for (const [re, t] of LEADING_EMOJI) {
    if (re.test(message)) return { text: message.replace(re, ''), tone: tone ?? t };
  }
  return { text: message, tone: tone ?? 'info' };
}

function open(kind: DialogRequest['kind'], message: unknown, options: DialogOptions = {}): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    queue = [...queue, { id: nextId++, kind, message: String(message ?? ''), resolve, ...options }];
    emit();
  });
}

function close(id: number, ok: boolean) {
  const item = queue.find((d) => d.id === id);
  queue = queue.filter((d) => d.id !== id);
  emit();
  item?.resolve(ok);
}

export function notify(message: unknown, options?: DialogOptions): Promise<void> {
  return open('alert', message, options).then(() => undefined);
}

export function confirmDialog(message: unknown, options?: DialogOptions): Promise<boolean> {
  return open('confirm', message, options);
}

const TONE_STYLE: Record<Tone, { icon: React.ReactNode; ring: string; button: string }> = {
  success: { icon: <CheckCircle2 size={28} className="text-green-400" />, ring: 'border-green-500/30', button: 'bg-green-500 text-black' },
  error: { icon: <XCircle size={28} className="text-red-400" />, ring: 'border-red-500/30', button: 'bg-red-500 text-white' },
  warning: { icon: <AlertTriangle size={28} className="text-amber-500" />, ring: 'border-amber-500/30', button: 'bg-amber-500 text-black' },
  info: { icon: <Info size={28} className="text-amber-500" />, ring: 'border-zinc-700', button: 'bg-amber-500 text-black' },
};

export const DialogHost: React.FC = () => {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const current = items[0];
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!current) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(current.id, current.kind === 'alert');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current]);

  if (!current) return null;

  const { text, tone } = parseMessage(current.message, current.tone);
  const style = TONE_STYLE[tone];
  const isConfirm = current.kind === 'confirm';

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={() => close(current.id, !isConfirm)}
    >
      <div
        data-app-dialog
        role={isConfirm ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={`dialog-${current.id}-text`}
        className={`w-full max-w-sm bg-zinc-950 border ${style.ring} rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0">{style.icon}</div>
          <div className="space-y-1 min-w-0">
            {current.title && (
              <p className="text-white font-black uppercase italic tracking-tighter text-sm">{current.title}</p>
            )}
            <p id={`dialog-${current.id}-text`} className="text-zinc-200 text-sm font-medium whitespace-pre-line break-words">
              {text}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          {isConfirm && (
            <button
              type="button"
              onClick={() => close(current.id, false)}
              className="flex-1 bg-zinc-800 text-white font-black py-3 rounded-2xl uppercase italic text-[11px]"
            >
              {current.cancelLabel ?? 'Cancelar'}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={() => close(current.id, true)}
            className={`flex-1 ${style.button} font-black py-3 rounded-2xl uppercase italic text-[11px]`}
          >
            {current.confirmLabel ?? (isConfirm ? 'Confirmar' : 'OK')}
          </button>
        </div>
      </div>
    </div>
  );
};
