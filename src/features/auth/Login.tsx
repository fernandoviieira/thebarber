import React, { useState, useEffect, useRef } from 'react';
import { Lock, Mail, Scissors, User, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { currentPathSegment, isShopSlug } from '@/lib/routes';
import { notify } from '@/lib/dialog';
import { Button, Field, inputClass } from '@/components/ui';
import { Turnstile, captchaErrorMessage, type TurnstileHandle } from '@/components/Turnstile';
import { LEGAL } from '@/lib/legal';

const legalLink = 'text-zinc-300 underline underline-offset-2 hover:text-white';

const WAIT_CAPTCHA = 'Aguarde a verificação de segurança terminar (logo acima do botão).';

interface LoginProps {
  /** abre direto em "Criar conta" (rota /registrar) */
  initialRegister?: boolean;
}

const Login: React.FC<LoginProps> = ({ initialRegister = false }) => {
  const navigate = useNavigate();
  const [isRegister, setIsRegister] = useState(initialRegister);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileHandle>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [currentBarbershop, setCurrentBarbershop] = useState<{ id: string, name: string } | null>(null);

  useEffect(() => {
    async function getBarbershopFromUrl() {
      const path = currentPathSegment().toLowerCase();

      if (isShopSlug(path)) {
        try {
          const { data } = await supabase
            .from('barbershops')
            .select('id, name')
            .eq('slug', path)
            .maybeSingle();

          if (data) setCurrentBarbershop(data);
        } catch (err) {
          console.error("Erro ao identificar unidade:", err);
        }
      } else {
        setCurrentBarbershop(null);
      }
    }
    getBarbershopFromUrl();
  }, []);

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);

    // Só o primeiro segmento (/slug ou /registrar): é o que está na lista de redirects do Supabase.
    const segment = currentPathSegment();
    const cleanTargetUrl = window.location.origin + (segment ? `/${segment}` : '/');

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: cleanTargetUrl,
          queryParams: {
            prompt: 'select_account',
            access_type: 'offline',
          },
          // OAuth não aceita metadata: o vínculo com a barbearia (slug da URL) e o
          // papel de dono (/registrar) são definidos após o login, em App.tsx.
        },
      });

      if (error) throw error;
    } catch (err: any) {
      console.error("Erro no Login Google:", err);
      setError(err.message);
      setLoading(false);
    }
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (isRegister && !acceptedTerms) {
      setError('Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.');
      return;
    }
    if (!captchaToken) {
      setError(WAIT_CAPTCHA);
      return;
    }
    setLoading(true);

    try {
      if (isRegister) {
        const segment = currentPathSegment();
        const isRegistrarPath = segment === 'registrar';
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            captchaToken,
            // O link de confirmação volta para a mesma página (/slug ou /registrar)
            emailRedirectTo: window.location.origin + (segment ? `/${segment}` : '/'),
            data: {
              full_name: name,
              role: isRegistrarPath ? 'admin' : 'client',
              barbershop_id: currentBarbershop?.id || null,
              // Registro do aceite (LGPD): qual versão dos documentos e quando
              terms_version: LEGAL.version,
              terms_accepted_at: new Date().toISOString(),
            }
          }
        });

        if (signUpError) throw signUpError;

        // Com a confirmação de e-mail ligada não há sessão até o usuário clicar no link
        if (signUpData.user && !signUpData.session) {
          notify(`Conta criada! Enviamos um link de confirmação para ${email}. Confirme e depois entre.`);
          setIsRegister(false);
        } else if (signUpData.session && !currentBarbershop) {
          notify('Conta de Administrador criada! Vamos configurar sua unidade.');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: { captchaToken },
        });
        if (signInError) throw signInError;
      }
    } catch (err: any) {
      setError(captchaErrorMessage(err?.message) || (/email not confirmed/i.test(err?.message ?? '')
        ? 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
        : err?.message || 'Erro na operação.'));
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setError('Digite seu e-mail para recuperar a senha.');
      return;
    }
    if (!captchaToken) {
      setError(WAIT_CAPTCHA);
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
        captchaToken,
      });
      if (error) throw error;
      notify('Link de recuperação enviado para seu e-mail!');
    } catch (err: any) {
      setError(captchaErrorMessage(err?.message) || err?.message);
    } finally {
      captchaRef.current?.reset();
      setLoading(false);
    }
  };

  const isOwnerSignup = !currentBarbershop;
  const title = isRegister
    ? (isOwnerSignup ? 'Crie sua conta' : 'Criar conta')
    : 'Entrar';
  const subtitle = isRegister
    ? (isOwnerSignup ? 'Comece o teste grátis e configure sua barbearia em minutos.' : `Cadastre-se para agendar na ${currentBarbershop?.name}.`)
    : (currentBarbershop ? `Acesse sua conta na ${currentBarbershop.name}.` : 'Acesse o painel da sua barbearia.');

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-zinc-950">
      {/* Lado visual (desktop) */}
      <div className="relative hidden lg:block overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1503951914875-452162b0f3f1?q=80&w=2070&auto=format&fit=crop"
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/50 to-zinc-950/20" />
        <div className="absolute bottom-0 left-0 right-0 p-12 space-y-3">
          <p className="text-3xl font-semibold tracking-tight text-white max-w-md leading-tight">
            {currentBarbershop ? currentBarbershop.name : 'Agenda, caixa e equipe da sua barbearia em um só lugar.'}
          </p>
          {!currentBarbershop && (
            <p className="text-zinc-300 max-w-md">Agendamento online, lembretes no WhatsApp, comissões e financeiro.</p>
          )}
        </div>
      </div>

      {/* Formulário */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2.5 mb-10">
            <span className="h-9 w-9 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center">
              <Scissors size={18} />
            </span>
            <span className="font-semibold text-white truncate">{currentBarbershop ? currentBarbershop.name : 'BarbersPro'}</span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="mt-1.5 text-sm text-zinc-400">{subtitle}</p>

          <button
            onClick={handleGoogleLogin}
            type="button"
            disabled={loading}
            className="mt-8 w-full h-11 rounded-xl border border-zinc-800 bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 transition-colors flex items-center justify-center gap-3 disabled:opacity-50"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.84z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l2.85 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Continuar com Google
          </button>
          <p className="mt-2.5 text-center text-xs text-zinc-500">
            Ao continuar, você concorda com os <a href="/termos" target="_blank" rel="noopener" className={legalLink}>Termos</a> e
            a <a href="/privacidade" target="_blank" rel="noopener" className={legalLink}>Política de Privacidade</a>.
          </p>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-zinc-800" /></div>
            <div className="relative flex justify-center"><span className="bg-zinc-950 px-3 text-xs text-zinc-500">ou com e-mail</span></div>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit} noValidate={false}>
            {isRegister && (
              <Field label="Nome" htmlFor="login-name">
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                  <input id="login-name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)}
                    className={`${inputClass} pl-10`} placeholder="Nome Completo" />
                </div>
              </Field>
            )}

            <Field label="E-mail" htmlFor="login-email">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                <input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  className={`${inputClass} pl-10`} placeholder="E-mail" />
              </div>
            </Field>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-sm font-medium text-zinc-300">Senha</label>
                {!isRegister && (
                  <button type="button" onClick={handleForgotPassword} className="text-sm text-zinc-400 hover:text-amber-400 transition-colors">
                    Esqueceu a senha?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                <input id="login-password" type="password" required autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pl-10`} placeholder="Sua senha" />
              </div>
            </div>

            {isRegister && (
              <label className="flex items-start gap-2.5 text-sm text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
                />
                <span>
                  Li e aceito os <a href="/termos" target="_blank" rel="noopener" className={legalLink}>Termos de Uso</a> e
                  a <a href="/privacidade" target="_blank" rel="noopener" className={legalLink}>Política de Privacidade</a>.
                </span>
              </label>
            )}

            <Turnstile ref={captchaRef} onToken={setCaptchaToken} />

            {error && (
              <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">{error}</div>
            )}

            <Button type="submit" block size="lg" loading={loading}>
              {!loading && <>{isRegister ? 'Criar conta' : 'Entrar'} <ArrowRight size={16} /></>}
            </Button>
          </form>

          <p className="mt-8 text-center text-sm text-zinc-400">
            {isRegister ? 'Já tem uma conta?' : 'Ainda não tem conta?'}{' '}
            <button
              onClick={() => {
                // Dono de barbearia se cadastra em /registrar, que cria a barbearia depois do cadastro
                if (!isRegister && isOwnerSignup && !initialRegister) { navigate('/registrar'); return; }
                setIsRegister(!isRegister);
                setError('');
              }}
              className="font-medium text-amber-400 hover:text-amber-300"
            >
              {isRegister ? 'Entrar' : isOwnerSignup ? 'Teste grátis' : 'Criar conta'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
