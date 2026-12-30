import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Zap,
  Crown,
  ShieldCheck,
  Loader2,
  Star,
  CreditCard,
  Settings,
  ArrowRight,
  AlertTriangle,
  CalendarClock,
  MessageCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { notify } from '@/lib/dialog';
import { SUPPORT_WHATSAPP_NUMBER } from '@/lib/legal';
import { isLicenseBlocked, useAuth } from '@/lib/auth';

type CheckoutState = 'idle' | 'confirming' | 'confirmed' | 'pending';

/**
 * Volta do checkout do Stripe (?checkout=success|canceled): a licença é liberada pelo webhook,
 * que pode levar alguns segundos. Recarrega o perfil até a licença aparecer ativa.
 */
function useCheckoutReturn(): CheckoutState {
  const { reloadProfile } = useAuth();
  const [initial] = useState(() => new URLSearchParams(window.location.search).get('checkout'));
  const [state, setState] = useState<CheckoutState>('idle');

  useEffect(() => {
    if (!initial) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('checkout')) {
      url.searchParams.delete('checkout');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    if (initial === 'canceled') {
      notify('Pagamento cancelado. Nenhuma cobrança foi feita.');
      return;
    }
    if (initial !== 'success') return;

    let cancelled = false;
    setState('confirming');
    (async () => {
      for (let i = 0; i < 20 && !cancelled; i++) {
        const profile = await reloadProfile();
        if (profile?.shop && profile.shop.subscription_status === 'active' && !isLicenseBlocked(profile.shop)) {
          if (!cancelled) setState('confirmed');
          return;
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      if (!cancelled) setState('pending');
    })();
    return () => { cancelled = true; };
  }, [initial, reloadProfile]);

  return state;
}

const CHECKOUT_MESSAGES: Record<Exclude<CheckoutState, 'idle'>, { tone: string; text: string }> = {
  confirming: { tone: 'border-amber-500/30 bg-amber-500/10 text-amber-200', text: 'Pagamento recebido! Confirmando a liberação da sua licença…' },
  confirmed: { tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200', text: 'Pagamento confirmado. Sua licença está ativa — obrigado!' },
  pending: { tone: 'border-zinc-700 bg-zinc-900 text-zinc-300', text: 'Ainda estamos aguardando a confirmação do pagamento (Pix e boleto podem levar alguns minutos). Atualize a página daqui a pouco. Se não liberar, fale com o suporte.' },
};

interface SubscriptionPageProps {
  barbershopId: string;
  barbershopName?: string;
  userEmail: string;
  subscriptionStatus?: string;
  expiresAt?: string | null;
  currentPlan?: string | null;
}

type Plan = {
  id: string;
  name: string;
  price: string;
  period: string;
  description: string;
  icon: React.ReactNode;
  popular?: boolean;
  color: string;
};

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Dias corridos (por calendário) até a expiração.
 * - 0: expira hoje
 * - 1: expira amanhã
 * - n>1: expira em n dias
 * - negativo: expirou há |n| dias
 */
function getDaysRemainingCalendar(expiresAtIso?: string | null) {
  if (!expiresAtIso) return null;

  const exp = new Date(expiresAtIso);
  if (Number.isNaN(exp.getTime())) return null;

  const today = startOfDay(new Date());
  const expDay = startOfDay(exp);

  const ms = expDay.getTime() - today.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function formatExpiryLabel(daysRemaining: number) {
  if (daysRemaining < 0) {
    const d = Math.abs(daysRemaining);
    return d === 1 ? 'Expirada há 1 dia' : `Expirada há ${d} dias`;
  }
  if (daysRemaining === 0) return 'Expira hoje';
  if (daysRemaining === 1) return 'Expira amanhã';
  return `Expira em ${daysRemaining} dias (corridos)`;
}

/** Mensal Fundador (R$ 69,90/mês), vendido só enquanto public.founder_slots_left() > 0 */
const FOUNDER_PRICE_ID = 'price_1UsW4SCTbvM1pa7Ex99KYket';

const SubscriptionPage: React.FC<SubscriptionPageProps> = ({
  barbershopId,
  barbershopName,
  userEmail,
  subscriptionStatus,
  expiresAt,
  currentPlan,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);
  const [isBillingLoading, setIsBillingLoading] = useState(false);
  const checkoutState = useCheckoutReturn();
  const [founderSlots, setFounderSlots] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc('founder_slots_left').then(({ data }) => {
      if (!cancelled && typeof data === 'number') setFounderSlots(data);
    });
    return () => { cancelled = true; };
  }, []);

  const PLANS: Plan[] = useMemo(
    () => [
      {
        id: 'price_1SwUNyCTbvM1pa7EeHFfabwj',
        name: 'Mensal PRO',
        price: '89,90',
        period: 'mês',
        description: 'Flexibilidade total para seu negócio.',
        icon: <Zap size={22} />,
        popular: false,
        color: 'from-zinc-500 to-zinc-800',
      },
      {
        id: 'price_1UsS7MCTbvM1pa7EPQA9kBeQ', // a cada 6 meses
        name: 'Semestral ELITE',
        price: '479,40',
        period: '6 meses',
        description: 'O preferido das barbearias que crescem.',
        icon: <Star size={22} />,
        popular: true,
        color: 'from-amber-400 to-amber-600',
      },
      {
        id: 'price_1SwTqVCTbvM1pa7EKBjA66GO',
        name: 'Anual BLACK',
        price: '838,80',
        period: 'ano',
        description: 'O melhor custo-benefício por dia.',
        icon: <Crown size={22} />,
        popular: false,
        color: 'from-amber-600 to-yellow-700',
      },
    ],
    []
  );

  const popularPlanId = useMemo(
    () => PLANS.find((p) => p.popular)?.id ?? PLANS[0]?.id ?? null,
    [PLANS]
  );

  useEffect(() => {
    if (!selectedPlanId && popularPlanId) setSelectedPlanId(popularPlanId);
  }, [popularPlanId, selectedPlanId]);

  const isSubActiveByStatus =
    subscriptionStatus === 'active' || subscriptionStatus === 'trialing';

  const daysRemaining = useMemo(
    () => getDaysRemainingCalendar(expiresAt),
    [expiresAt]
  );

  const isUrgent = useMemo(() => {
    if (daysRemaining === null) return false;
    return daysRemaining <= 10;
  }, [daysRemaining]);

  const isExpired = daysRemaining !== null && daysRemaining < 0;
  const isOperationallyActive = isSubActiveByStatus && !isExpired;

  const statusTone = useMemo(() => {
    if (isExpired) return 'danger';
    if (isUrgent) return 'danger';
    if (subscriptionStatus === 'active') return 'ok';
    if (subscriptionStatus === 'trialing') return 'warn';
    return 'muted';
  }, [subscriptionStatus, isUrgent, isExpired]);

  const statusLabel = useMemo(() => {
    if (daysRemaining !== null) return formatExpiryLabel(daysRemaining);

    if (subscriptionStatus === 'trialing') return 'Período de Teste Grátis';
    if (subscriptionStatus === 'active') return 'Plano Profissional Ativo';
    if (subscriptionStatus === 'canceled') return 'Assinatura Cancelada';
    return 'Aguardando Ativação';
  }, [subscriptionStatus, daysRemaining]);

  const helperLine = useMemo(() => {
    if (isExpired) {
      return 'Sua licença está expirada. Reative agora para evitar bloqueio da unidade e da Sarah AI.';
    }

    if (isUrgent && isSubActiveByStatus) {
      return 'Renove antes do vencimento para manter sua unidade e a Sarah AI sem interrupções.';
    }

    if (isOperationallyActive) {
      return 'Sua unidade está operando em alta performance.';
    }

    return 'Sua licença não está ativa. Selecione um plano abaixo para liberar o acesso.';
  }, [isExpired, isUrgent, isSubActiveByStatus, isOperationallyActive]);

  const handleSubscribe = async (priceId: string) => {
    if (subscriptionStatus === 'active' && !isUrgent && !isExpired) return;

    setLoadingPlanId(priceId);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: {
          barbershopId,
          userEmail,
          priceId,
        },
      });

      if (error) {
        console.error('Erro Invoke:', error);
        let message = '';
        try {
          message = (await (error as { context?: Response }).context?.json())?.error ?? '';
        } catch {
          // resposta sem JSON
        }
        throw new Error(message || error.message);
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error('URL de checkout não retornada');
      }
    } catch (err: any) {
      console.error('Erro completo no checkout:', err);
      notify(`Erro ao iniciar checkout: ${err.message || 'Tente novamente.'}`);
    } finally {
      setLoadingPlanId(null);
    }
  };

  const handleManageBilling = async () => {
    setIsBillingLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-portal-session', {
        body: { barbershopId },
      });

      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch {
      notify('Você ainda não possui uma assinatura ativa. Escolha um plano abaixo primeiro!');
    } finally {
      setIsBillingLoading(false);
    }
  };

  const handleWhatsAppPayment = (plan: Plan) => {
    const safeBarbershopName = barbershopName?.trim() || 'Não informado';
    const safeCurrentPlan = currentPlan?.trim() || 'Nenhum';
    const safeSubscriptionStatus = subscriptionStatus || 'inactive';

    const message = [
      'Olá! 👋',
      '',
      'Quero contratar um plano via WhatsApp para minha barbearia.',
      '',
      '📦 *Plano escolhido*',
      `• Nome: ${plan.name}`,
      `• Valor: R$ ${plan.price}`,
      `• Período: ${plan.period}`,
      '',
      '🏪 *Dados da barbearia*',
      `• Nome: ${safeBarbershopName}`,
      `• ID: ${barbershopId}`,
      `• E-mail: ${userEmail}`,
      '',
      '🧾 *Status atual da assinatura*',
      `• Status: ${safeSubscriptionStatus}`,
      `• Plano atual: ${safeCurrentPlan}`,
      `• Situação: ${statusLabel}`,
      '',
      'Pode me passar as instruções para pagamento?'
    ].join('\n');

    const whatsappUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const canOpenBillingPortal = isSubActiveByStatus || isUrgent;

  return (
    <div className="max-w-6xl mx-auto space-y-12 animate-in fade-in duration-700 pb-20">
      {checkoutState !== 'idle' && (
        <div role="status" className={`flex items-center gap-3 rounded-2xl border px-5 py-4 text-sm ${CHECKOUT_MESSAGES[checkoutState].tone}`}>
          {checkoutState === 'confirming' && <Loader2 size={16} className="animate-spin shrink-0" />}
          {checkoutState === 'confirmed' && <Check size={16} className="shrink-0" />}
          <span>{CHECKOUT_MESSAGES[checkoutState].text}</span>
        </div>
      )}

      {/* 1) STATUS BAR */}
      <div
        className={`
          border rounded-3xl p-5 lg:p-8 flex flex-col md:flex-row items-center justify-between gap-6 transition-all duration-500
          ${
            statusTone === 'danger'
              ? 'bg-red-500/10 border-red-500/40'
              : 'bg-zinc-900/50 border-white/5'
          }
        `}
      >
        <div className="flex items-center gap-6">
          <div
            className={`
              p-4 rounded-2xl shadow-lg
              ${statusTone === 'danger' ? 'bg-red-500 text-white' : ''}
              ${statusTone === 'ok' ? 'bg-green-500/10 text-green-500' : ''}
              ${statusTone === 'warn' ? 'bg-amber-500/10 text-amber-500' : ''}
              ${statusTone === 'muted' ? 'bg-white/5 text-slate-400' : ''}
            `}
          >
            {statusTone === 'danger' ? (
              <AlertTriangle size={28} />
            ) : (
              <ShieldCheck size={28} />
            )}
          </div>

          <div>
            <div className="flex items-center gap-3 mb-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Plano Atual:{' '}
                <span className="text-white ml-1">{currentPlan || 'Nenhum'}</span>
              </p>

              {isOperationallyActive && (
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
              )}
            </div>

            <h3 className="text-white font-semibold text-xl lg:text-2xl leading-none tracking-tight">
              {statusLabel}
            </h3>

            <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 font-bold uppercase tracking-wide">
              <CalendarClock size={14} className="opacity-80" />
              <span>{helperLine}</span>
            </div>
          </div>
        </div>

        <button
          onClick={handleManageBilling}
          disabled={
            isBillingLoading || subscriptionStatus === 'trialing' || !canOpenBillingPortal
          }
          className={`flex items-center gap-3 px-8 py-4 rounded-2xl transition-all group border font-semibold uppercase text-xs tracking-wide
          ${
              statusTone === 'danger'
                ? 'bg-red-500 text-white border-red-400 hover:bg-red-600 shadow-xl shadow-red-500/20'
                : canOpenBillingPortal && subscriptionStatus !== 'trialing'
                ? 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                : 'bg-white/5 border-white/5 opacity-30 cursor-not-allowed'
            }
          `}
        >
          {isBillingLoading ? (
            <Loader2 className="animate-spin" size={18} />
          ) : (
            <Settings size={18} />
          )}
          <span>
            {statusTone === 'danger'
              ? 'Resolver Faturamento'
              : 'Configurações de Cobrança'}
          </span>
        </button>
      </div>

      {/* 2) TÍTULO */}
      <div className="text-center space-y-4">
        <h2 className="text-4xl md:text-7xl font-semibold tracking-tight leading-none text-white">
          POTENCIALIZE <br /> <span className="text-amber-500">SUA UNIDADE</span>
        </h2>
        <p className="text-slate-500 uppercase text-xs tracking-wide font-bold">
          Assine agora e libere acesso ilimitado
        </p>
      </div>

      {/* PREÇO DE FUNDADOR: só enquanto houver vaga */}
      {founderSlots !== null && founderSlots > 0 && (
        <div className="rounded-3xl border-2 border-amber-500 bg-gradient-to-br from-amber-500/15 to-transparent p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex-1 space-y-2">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-400">
              <Crown size={14} /> Preço de fundador · restam {founderSlots} de 10 vagas
            </p>
            <h3 className="text-3xl font-semibold text-white">R$ 69,90 por mês</h3>
            <p className="text-sm text-zinc-300 max-w-xl">
              Para as 10 primeiras barbearias. O valor fica fixo enquanto sua assinatura estiver ativa.
              Os mesmos recursos dos outros planos.
            </p>
          </div>
          <button
            onClick={() => handleSubscribe(FOUNDER_PRICE_ID)}
            disabled={(subscriptionStatus === 'active' && !isUrgent && !isExpired) || loadingPlanId === FOUNDER_PRICE_ID}
            className="md:w-64 py-5 px-6 rounded-2xl font-semibold text-sm bg-amber-500 text-black hover:bg-amber-400 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loadingPlanId === FOUNDER_PRICE_ID
              ? <Loader2 className="animate-spin" size={18} />
              : <>Assinar como fundador <ArrowRight size={16} /></>}
          </button>
        </div>
      )}

      {/* 3) GRID DE PLANOS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {PLANS.map((plan) => {
          const isSelected = selectedPlanId === plan.id;
          const isLoading = loadingPlanId === plan.id;

          const checkoutDisabled =
            subscriptionStatus === 'active' && !isUrgent && !isExpired;

          return (
            <div
              key={plan.id}
              onClick={() => setSelectedPlanId(plan.id)}
              className={`
                relative flex flex-col rounded-3xl p-10 transition-all duration-500 cursor-pointer
                min-w-0 overflow-hidden
          ${
                  plan.popular
                    ? 'bg-gradient-to-b from-amber-500/10 to-transparent border-2 border-amber-500 shadow-2xl'
                    : 'bg-zinc-900/40 border border-white/5'
                }
                ${isSelected ? 'scale-[1.02] ring-2 ring-amber-500/50 bg-amber-500/5' : 'hover:-translate-y-2'}
                ${checkoutDisabled ? 'opacity-50 grayscale-[0.5]' : ''}
              `}
            >
              {plan.popular && (
                <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 bg-amber-500 text-black text-xs px-6 py-2 rounded-full font-semibold">
                  Mais Popular
                </div>
              )}

              <div
                className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${plan.color} flex items-center justify-center text-white mb-10 shadow-xl`}
              >
                {plan.icon}
              </div>

              <h3 className="text-3xl font-semibold text-white mb-2">
                {plan.name}
              </h3>

              <p className="text-slate-500 text-xs uppercase tracking-wide mb-10 font-bold leading-relaxed">
                {plan.description}
              </p>

              <div className="mb-10 flex flex-wrap items-end gap-x-2 gap-y-2 min-w-0">
                <span className="text-xl sm:text-2xl font-semibold text-white/30 leading-none">
                  R$
                </span>

                <span className="text-5xl sm:text-6xl font-semibold tracking-tight text-white leading-none">
                  {plan.price}
                </span>

                <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-300 whitespace-nowrap">
                  / {plan.period}
                </span>
              </div>

              <div className="space-y-5 mb-12 flex-1">
                {[
                  'Agendamento Ilimitado',
                  'Sarah AI Insights',
                  'Gestão Financeira',
                  'Estoque & Vendas',
                ].map((f, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <div className="p-1 rounded-full bg-amber-500/20 text-amber-500">
                      <Check size={14} />
                    </div>
                    <span className="text-xs font-semibold text-slate-300">
                      {f}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSubscribe(plan.id);
                  }}
                  disabled={checkoutDisabled || isLoading}
                  className={`
                    w-full py-6 rounded-2xl font-semibold uppercase text-xs tracking-wide transition-all flex items-center justify-center gap-3
          ${
                      plan.popular
                        ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }
                    ${checkoutDisabled ? 'cursor-not-allowed' : ''}
                  `}
                >
                  {isLoading ? (
                    <Loader2 className="animate-spin" size={20} />
                  ) : (
                    <>
                      <span>{isSelected ? 'Confirmar Plano' : 'Selecionar'}</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleWhatsAppPayment(plan);
                  }}
                  className="
                    relative w-full overflow-hidden rounded-2xl
                    bg-gradient-to-r from-green-500 via-emerald-500 to-green-600
                    py-5 px-5
                    font-black uppercase text-[11px] tracking-widest text-white
                    transition-all duration-300
                    hover:scale-[1.01] hover:from-green-600 hover:via-emerald-600 hover:to-green-700
                    shadow-lg shadow-green-500/20
                    border border-white/10
                  "
                >
                  <div className="absolute inset-0 bg-[linear-gradient(120deg,transparent,rgba(255,255,255,0.14),transparent)] -translate-x-full hover:translate-x-full transition-transform duration-1000" />

                  <div className="relative flex items-center justify-center gap-3">
                    <div className="relative flex items-center justify-center">
                      <span className="absolute inline-flex h-4 w-4 rounded-full bg-white/30 animate-ping" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
                    </div>

                    <MessageCircle size={18} />
                    <span>Pagar via WhatsApp</span>
                  </div>

                  <div className="relative mt-2 text-xs font-extrabold text-white/80 text-center">
                    Atendimento rápido
                  </div>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <footer className="text-center pt-10 space-y-4 opacity-50">
        <div className="flex items-center justify-center gap-8 text-slate-500">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <ShieldCheck size={16} /> Safe Checkout
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CreditCard size={16} /> Stripe Secure
          </div>
        </div>
      </footer>
    </div>
  );
};

export default SubscriptionPage;
