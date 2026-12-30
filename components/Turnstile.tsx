// Verificação anti-robô do Cloudflare Turnstile para login, cadastro e recuperação de senha.
// O token vai em options.captchaToken nas chamadas do supabase.auth, e quem confere é o
// Supabase (Authentication → Attack Protection, com a secret key). Cada token vale uma vez:
// chame reset() depois de cada tentativa para gerar outro.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

// A site key é pública. VITE_TURNSTILE_SITE_KEY permite trocar sem mexer no código.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAHJvE36lUVNLeUgW';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error('Falha ao carregar o Turnstile'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export type TurnstileHandle = {
  /** Descarta o token atual e gera outro (tokens valem uma vez só). */
  reset: () => void;
};

type Props = {
  onToken: (token: string | null) => void;
  className?: string;
};

export const Turnstile = forwardRef<TurnstileHandle, Props>(({ onToken, className }, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          theme: 'dark',
          size: 'flexible',
          language: 'pt-br',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => {
            onTokenRef.current(null);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // widget já removido
        }
      }
      widgetIdRef.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current(null);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.reset(widgetIdRef.current);
        } catch {
          // widget desmontado
        }
      }
    },
  }), []);

  return (
    <div className={className}>
      <div ref={containerRef} />
      {failed && (
        <p className="text-xs text-red-300">
          Não foi possível carregar a verificação de segurança. Confira sua conexão e recarregue a página.
        </p>
      )}
    </div>
  );
});

Turnstile.displayName = 'Turnstile';

/** Traduz o erro de captcha do Supabase para uma mensagem que o usuário entende. */
export function captchaErrorMessage(message: string | undefined): string | null {
  return message && /captcha/i.test(message)
    ? 'A verificação de segurança falhou ou expirou. Tente de novo.'
    : null;
}
