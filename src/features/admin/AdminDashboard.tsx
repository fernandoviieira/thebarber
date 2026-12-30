import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useBooking } from '@/features/booking/BookingContext';
import { supabase } from '@/lib/supabase';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { ptBR } from 'date-fns/locale';
import {
  DollarSign,
  TrendingUp,
  Loader2,
  Calendar as CalendarIcon,
  Clock,
  X,
  CheckCircle2,
  BrainCircuit,
  CreditCard,
  MinusCircle,
  Volume2,
  VolumeX,
  ShieldCheck,
  AlertTriangle,
  CalendarClock
} from 'lucide-react';
import { Badge, Button, Card, PageHeader } from '@/components/ui';
import ShareShopCard from './ShareShopCard';

interface AdminDashboardProps {
  barbershopId: string;
  expiresAt?: string | null;
  subscriptionStatus?: string | null;
  currentPlan?: string | null;
}

type Appointment = {
  id: string;
  barbershop_id: string;
  barber_id?: string | null;
  date: string; // "YYYY-MM-DD"
  time: string;
  status: string;
  barber: string;
  customerName: string;
  service: string;
  price: number | string;
  original_price?: number | string | null;
  payment_method?: string | null;
  tip_amount: number | string;
};

type Barber = {
  id: string;
  name: string;
  commission_rate?: number | null;
};

type Expense = {
  id: string;
  barbershop_id: string | null;
  date: string | null;
  amount: number | string;
  description: string;
};

const parseDateSafe = (dateStr: string | null | undefined): Date | null => {
  if (!dateStr) return null;
  try {
    // Força meia-noite UTC pra evitar variação por fuso em datas "YYYY-MM-DD"
    const date = new Date(dateStr + 'T00:00:00.000Z');
    return isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
};

const parseNumberSafe = (value: any): number => {
  const num = Number(value);
  return isNaN(num) ? 0 : num;
};

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Dias corridos (por calendário) até expirar.
 * 0: expira hoje, 1: amanhã, negativo: já expirou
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

const AdminDashboard: React.FC<AdminDashboardProps> = ({
  barbershopId,
  expiresAt,
  subscriptionStatus: _subscriptionStatus,
  currentPlan
}) => {
  const { appointments, fetchAppointments } = useBooking();

  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [trialDate, setTrialDate] = useState<string | null>(null); // ✅ corrigido
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [machineFees, setMachineFees] = useState({
    dinheiro: 0,
    pix: 0,
    debito: 1.99,
    credito: 4.99,
    pacote: 0
  });

  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([
    new Date(),
    new Date()
  ]);
  const [startDate, endDate] = dateRange;

  const [isSarahAnalyzing, setIsSarahAnalyzing] = useState(false);
  const [sarahMessage, setSarahMessage] = useState<string | null>(null);

  const [isAudioEnabled, setIsAudioEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(`audio_enabled_${barbershopId}`);
      return saved === 'true';
    }
    return false;
  });

  const fetchData = useCallback(async () => {
    if (!barbershopId) return;

    setLoadingData(true);
    try {
      const [barbersRes, settingsRes, expensesRes, shopRes] = await Promise.all([
        supabase.from('barbers').select('*').eq('barbershop_id', barbershopId).limit(100),
        supabase
          .from('barbershop_settings')
          .select('*')
          .eq('barbershop_id', barbershopId)
          .maybeSingle(),
        supabase.from('expenses').select('*').eq('barbershop_id', barbershopId),
        supabase
          .from('barbershops')
          .select('trial_ends_at')
          .eq('id', barbershopId)
          .single()
      ]);

      if (barbersRes.data) setBarbers(barbersRes.data);
      if (expensesRes.data) setAllExpenses(expensesRes.data);

      if (shopRes.data?.trial_ends_at) setTrialDate(shopRes.data.trial_ends_at);
      else setTrialDate(null);

      if (settingsRes.data) {
        setMachineFees({
          dinheiro: parseNumberSafe(settingsRes.data.fee_dinheiro),
          pix: parseNumberSafe(settingsRes.data.fee_pix),
          debito: parseNumberSafe(settingsRes.data.fee_debito),
          credito: parseNumberSafe(settingsRes.data.fee_credito),
          pacote: 0
        });
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoadingData(false);
    }
  }, [barbershopId]);

  useEffect(() => {
    if (barbershopId && fetchAppointments) fetchAppointments(barbershopId);
  }, [barbershopId, fetchAppointments]);

  useEffect(() => {
    fetchData();
    if (!barbershopId) return;

    const channel = supabase
      .channel(`admin_realtime_${barbershopId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'appointments',
          filter: `barbershop_id=eq.${barbershopId}`
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && isAudioEnabled) {
            const audio = new Audio('/sounds/notification.wav');
            audio
              .play()
              .catch(() => console.warn('Interaja com a página para liberar áudio'));
          }

          if (fetchAppointments) fetchAppointments(barbershopId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [barbershopId, fetchData, isAudioEnabled, fetchAppointments]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (loadingData) {
        setLoadingData(false);
      }
    }, 5000);

    return () => clearTimeout(timeout);
  }, [loadingData]);

  useEffect(() => {
    if (barbershopId) {
      localStorage.setItem(`audio_enabled_${barbershopId}`, isAudioEnabled.toString());
    }
  }, [isAudioEnabled, barbershopId]);

  const pendingApps = useMemo(() => {
    return ((appointments as Appointment[]) || []).filter(
      (app) => app.status === 'pendente' && app.barbershop_id === barbershopId
    );
  }, [appointments, barbershopId]);

  const filteredApps = useMemo(() => {
    if (!startDate || !endDate || !appointments) return [];

    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);

    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    return (appointments as Appointment[]).filter((app) => {
      if (app.barbershop_id !== barbershopId) return false;

      const [year, month, day] = app.date.split('-').map(Number);
      const appDate = new Date(year, month - 1, day);

      return appDate >= start && appDate <= end;
    });
  }, [appointments, barbershopId, startDate, endDate]);

  const totalBruto = useMemo(() => {
    return filteredApps
      .filter((app) => app.status === 'finalizado')
      .reduce((acc, curr) => {
        const valor = parseNumberSafe(curr.original_price) || parseNumberSafe(curr.price);
        return acc + valor;
      }, 0);
  }, [filteredApps]);

  const totalLiquidoReal = useMemo(() => {
    return filteredApps
      .filter((app) => app.status === 'finalizado')
      .reduce((acc, curr) => {
        const metodo = (curr.payment_method || 'dinheiro').toLowerCase();
        const taxa = (machineFees[metodo as keyof typeof machineFees] || 0) / 100;
        return acc + parseNumberSafe(curr.price) * (1 - taxa);
      }, 0);
  }, [filteredApps, machineFees]);

  const barberPerformance = useMemo(() => {
    return barbers
      .map((barber) => {
        const servicesDone = filteredApps.filter((app) => {
          if (app.status !== 'finalizado') return false;
          if (app.barber_id) return app.barber_id === barber.id;

          return (
            (app.barber || '').trim().toLowerCase() ===
            (barber.name || '').trim().toLowerCase()
          );
        });

        const bruto = servicesDone.reduce((acc, curr) => acc + parseNumberSafe(curr.price), 0);
        const gorjetas = servicesDone.reduce(
          (acc, curr) => acc + parseNumberSafe(curr.tip_amount),
          0
        );
        const rate = parseNumberSafe(barber.commission_rate);

        return {
          ...barber,
          count: servicesDone.length,
          bruto,
          gorjetas,
          comissaoValor: bruto * (rate / 100)
        };
      })
      .sort((a, b) => b.bruto - a.bruto);
  }, [barbers, filteredApps]);

  const totalExpenses = useMemo(() => {
    const start = startDate ? new Date(startDate).setUTCHours(0, 0, 0, 0) : 0;
    const end = endDate ? new Date(endDate).setUTCHours(23, 59, 59, 999) : 0;

    return allExpenses
      .filter((exp) => {
        const d = parseDateSafe(exp.date);
        return d && d.getTime() >= start && d.getTime() <= end;
      })
      .reduce((acc, exp) => acc + parseNumberSafe(exp.amount), 0);
  }, [allExpenses, startDate, endDate]);

  const totalComissoes = useMemo(
    () => barberPerformance.reduce((acc, curr) => acc + curr.comissaoValor, 0),
    [barberPerformance]
  );

  const totalGorjeta = useMemo(
    () => barberPerformance.reduce((acc, curr) => acc + curr.gorjetas, 0),
    [barberPerformance]
  );

  const lucroLiquidoRealFinal = useMemo(
    () => totalLiquidoReal - totalComissoes - totalExpenses,
    [totalLiquidoReal, totalComissoes, totalExpenses]
  );

  const custosOperacionais = useMemo(
    () => totalBruto - totalLiquidoReal + totalComissoes + totalGorjeta,
    [totalBruto, totalLiquidoReal, totalComissoes, totalGorjeta]
  );

  const handleApprove = async (id: string) => {
    await supabase.from('appointments').update({ status: 'confirmado' }).eq('id', id);
    if (fetchAppointments) fetchAppointments(barbershopId);
  };

  const handleReject = async (id: string) => {
    await supabase.from('appointments').update({ status: 'cancelado' }).eq('id', id);
    if (fetchAppointments) fetchAppointments(barbershopId);
  };

  const analyzeWithSarah = async () => {
    setIsSarahAnalyzing(true);
    setSarahMessage(null);

    try {
      const payload = {
        barbershopId,
        faturamentoBruto: totalBruto,
        lucroLiquido: lucroLiquidoRealFinal,
        status: lucroLiquidoRealFinal < 0 ? 'PREJUÍZO' : 'LUCRO',
        barbeiros: barberPerformance.map((b) => ({ nome: b.name, faturamento: b.bruto }))
      };

      const { data, error } = await supabase.functions.invoke('get-ai-insights', { body: payload });
      if (error || !data?.insight) {
        const status = (error as { context?: Response } | null)?.context?.status;
        setSarahMessage(status === 409
          ? 'A análise de hoje já está sendo gerada. Tente de novo em instantes.'
          : 'Não foi possível gerar insights agora.');
        return;
      }
      // Uma análise por dia: a de hoje fica salva e volta igual até amanhã
      const at = data.generatedAt
        ? new Date(data.generatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
        : null;
      setSarahMessage(`${data.insight}\n\nAnálise de hoje${at ? `, gerada às ${at}` : ''}. Uma nova fica disponível amanhã.`);
    } catch {
      setSarahMessage('Não foi possível gerar insights agora.');
    } finally {
      setIsSarahAnalyzing(false);
    }
  };

  // ---- Trial UI ----
  const trialEnd = useMemo(() => {
    if (!trialDate) return 0;
    return Math.max(
      0,
      Math.ceil((new Date(trialDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    );
  }, [trialDate]);

  // (Opcional) só pra deixar a barrinha “bonita” quando não existe total real.
  // O teste grátis dura 20 dias (barbershops_billing_guard).
  const trialTotalDays = 20;
  const trialRemainingPct = useMemo(() => {
    if (!trialDate) return 0;
    return Math.max(0, Math.min(100, (trialEnd / trialTotalDays) * 100));
  }, [trialDate, trialEnd]);

  // ---- Plano UI ----
  const planDaysRemaining = useMemo(() => getDaysRemainingCalendar(expiresAt), [expiresAt]);

  const planTotalDays = useMemo(() => {
    const p = (currentPlan || '').toLowerCase();
    if (p.includes('mensal')) return 30;
    if (p.includes('semestral')) return 180;
    if (p.includes('anual')) return 365;
    return null;
  }, [currentPlan]);

  const planInfo = useMemo(() => {
    if (planDaysRemaining === null) return null;

    const isExpired = planDaysRemaining < 0;
    const isUrgent = !isExpired && planDaysRemaining <= 10;

    const label =
      isExpired
        ? `Expirado há ${Math.abs(planDaysRemaining)} dia(s)`
        : planDaysRemaining === 0
          ? 'Expira hoje'
          : planDaysRemaining === 1
            ? 'Expira amanhã'
            : `Expira em ${planDaysRemaining} dias`;

    const tone: 'ok' | 'urgent' | 'expired' = isExpired ? 'expired' : isUrgent ? 'urgent' : 'ok';

    const remainingPct =
      planTotalDays && !isExpired
        ? Math.max(0, Math.min(100, (planDaysRemaining / planTotalDays) * 100))
        : null;

    return { tone, label, remainingPct };
  }, [planDaysRemaining, planTotalDays]);

  if (loadingData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <Loader2 className="animate-spin text-amber-500" size={32} />
        <span className="text-sm text-zinc-400">Carregando visão geral…</span>
      </div>
    );
  }

  const brlFmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // Um único aviso de licença: teste grátis, vencimento próximo ou expirado. Plano em dia não ocupa espaço.
  const licenseNotice = (() => {
    if (planInfo && planInfo.tone === 'expired') {
      return { tone: 'red' as const, title: `Assinatura ${planInfo.label.toLowerCase()}`, text: 'Renove para manter o acesso a todos os módulos.' };
    }
    if (trialDate && trialEnd > 0) {
      return { tone: 'amber' as const, title: `Teste grátis: ${trialEnd === 1 ? 'resta 1 dia' : `restam ${trialEnd} dias`}`, text: 'Escolha um plano para continuar usando sem interrupção.', pct: trialRemainingPct };
    }
    if (planInfo && planInfo.tone === 'urgent') {
      return { tone: 'amber' as const, title: `Assinatura ${currentPlan ? `(${currentPlan}) ` : ''}${planInfo.label.toLowerCase()}`, text: 'Renove antes do vencimento para não bloquear o painel.' };
    }
    return null;
  })();

  return (
    <div>
      <div className="max-w-[1400px] mx-auto space-y-6">
        <PageHeader
          title="Visão geral"
          description={
            planInfo && planInfo.tone === 'ok' && !licenseNotice
              ? <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-emerald-400" /> Plano {currentPlan || 'ativo'} · {planInfo.label.toLowerCase()}</span>
              : 'Faturamento, custos e desempenho da equipe no período.'
          }
          actions={
            <>
              <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800">
                <CalendarIcon size={16} className="text-zinc-400" />
                <DatePicker
                  selectsRange
                  startDate={startDate}
                  endDate={endDate}
                  onChange={(update) => setDateRange(update)}
                  locale={ptBR}
                  dateFormat="dd/MM/yyyy"
                  className="bg-transparent text-white text-sm outline-none cursor-pointer w-[190px]"
                  placeholderText="Filtrar período"
                />
              </div>
              <Button
                variant="secondary"
                onClick={() => setIsAudioEnabled((prev) => !prev)}
                aria-pressed={isAudioEnabled}
                title={isAudioEnabled ? 'Som de novos agendamentos ligado' : 'Som de novos agendamentos desligado'}
              >
                {isAudioEnabled ? <Volume2 size={16} /> : <VolumeX size={16} className="text-zinc-500" />}
                <span className="hidden sm:inline">{isAudioEnabled ? 'Som ligado' : 'Som desligado'}</span>
              </Button>
            </>
          }
        />

        <ShareShopCard />

        {licenseNotice && (
          <div
            role="status"
            className={`flex items-start gap-3 rounded-xl border p-4 ${licenseNotice.tone === 'red' ? 'border-red-500/30 bg-red-500/10' : 'border-amber-500/30 bg-amber-500/10'}`}
          >
            {licenseNotice.tone === 'red'
              ? <AlertTriangle size={18} className="mt-0.5 text-red-400 flex-shrink-0" />
              : <CalendarClock size={18} className="mt-0.5 text-amber-400 flex-shrink-0" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white">{licenseNotice.title}</p>
              <p className="text-sm text-zinc-400">{licenseNotice.text}</p>
              {'pct' in licenseNotice && typeof licenseNotice.pct === 'number' && (
                <div className="mt-2 h-1 w-full max-w-xs rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${licenseNotice.pct}%` }} />
                </div>
              )}
            </div>
          </div>
        )}

        {pendingApps.length > 0 && (
          <Card padded={false}>
            <div className="flex items-center gap-2 px-5 py-4 border-b border-zinc-800">
              <Clock className="text-amber-500" size={16} />
              <h2 className="font-semibold text-white">Aguardando confirmação</h2>
              <Badge tone="amber">{pendingApps.length}</Badge>
            </div>
            <ul className="divide-y divide-zinc-800">
              {pendingApps.map((app) => (
                <li key={app.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{app.customerName}</p>
                    <p className="text-sm text-zinc-400 truncate">
                      {new Date(app.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} às {app.time} · {app.service} com {app.barber}
                    </p>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => handleReject(app.id)} aria-label={`Recusar ${app.customerName}`}>
                      <X size={16} /> <span className="hidden sm:inline">Recusar</span>
                    </Button>
                    <Button size="sm" onClick={() => handleApprove(app.id)} aria-label={`Confirmar ${app.customerName}`}>
                      <CheckCircle2 size={16} /> <span className="hidden sm:inline">Confirmar</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          <StatCard label="Faturamento" value={totalBruto} icon={<DollarSign size={16} />} />
          <StatCard label="Custos operacionais" value={custosOperacionais} icon={<CreditCard size={16} />} hint="Taxas e comissões" />
          <StatCard label="Lucro líquido" value={lucroLiquidoRealFinal} icon={<TrendingUp size={16} />} emphasis />
          <StatCard label="Despesas" value={totalExpenses} icon={<MinusCircle size={16} />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pb-6">
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-white">Desempenho por profissional</h2>
              <span className="text-sm text-zinc-500">Faturamento no período</span>
            </div>
            {barberPerformance.length === 0 ? (
              <p className="text-sm text-zinc-500 py-6">Nenhum atendimento no período.</p>
            ) : (
              <div className="space-y-5">
                {barberPerformance.map((b) => (
                  <div key={b.id}>
                    <div className="flex justify-between items-baseline gap-3 mb-2">
                      <span className="text-sm font-medium text-white truncate">
                        {b.name} <span className="text-zinc-500 font-normal">· {b.count} {b.count === 1 ? 'atendimento' : 'atendimentos'}</span>
                      </span>
                      <span className="text-sm font-semibold text-white tabular-nums">{brlFmt(b.bruto)}</span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-all duration-700"
                        style={{ width: `${totalBruto > 0 ? (b.bruto / totalBruto) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <BrainCircuit size={18} className="text-amber-500" />
              <h2 className="font-semibold text-white">Análise com IA</h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed flex-1 whitespace-pre-line">
              {sarahMessage || 'Escolha um período e gere um resumo com pontos de atenção e sugestões para o seu negócio. Uma análise por dia.'}
            </p>
            <Button className="mt-5" block onClick={analyzeWithSarah} loading={isSarahAnalyzing}>
              {isSarahAnalyzing ? 'Analisando…' : 'Gerar análise'}
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ label, value, icon, hint, emphasis = false }: {
  label: string;
  value: number;
  icon: React.ReactNode;
  hint?: string;
  emphasis?: boolean;
}) => {
  const safeValue = Number.isFinite(value) ? value : 0;
  const isNegative = safeValue < 0;

  return (
    <div className={`rounded-2xl border p-4 md:p-5 ${emphasis ? 'border-amber-500/30 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900/60'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-zinc-400">{label}</p>
        <span className="text-zinc-500">{icon}</span>
      </div>
      <p className={`mt-2 md:mt-3 text-lg sm:text-2xl lg:text-[28px] font-semibold tracking-tight tabular-nums ${isNegative ? 'text-red-400' : 'text-white'}`}>
        {safeValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
      </p>
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
};

export default AdminDashboard;
