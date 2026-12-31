import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Check,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Crown
} from 'lucide-react';
import { useBooking } from './BookingContext';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';
import { parseDurationMinutes } from '@/lib/schedule';
import { APPOINTMENT_WHATSAPP_ENABLED } from '@/lib/features';
import WaitlistPrompt from './WaitlistPrompt';
import PixPayment, { type ShopPix } from './PixPayment';
import { notify } from '@/lib/dialog';

type WorkDay = { active: boolean; start: string; end: string };
// Só as colunas que a tela usa. Barbeiros vêm da RPC get_shop_barbers (dados de vitrine, sem comissão)
const SERVICE_COLUMNS = 'id, name, price, duration';
type Barber = Pick<Tables<'barbers'>, 'id' | 'name' | 'photo'> & { work_days: Record<string, WorkDay> | null };
type Service = Pick<Tables<'services'>, 'id' | 'name' | 'price' | 'duration'>;

interface BookingFlowProps {
  onComplete: () => void;
}

type ServiceCategory =
  | 'Todos'
  | 'Corte'
  | 'Barba'
  | 'Sobrancelha'
  | 'Combo'
  | 'Químicos'
  | 'Infantil'
  | 'Outros';

/* =========================
   ✅ PREMIUM UI COMPONENTS
   ========================= */

const ServiceCardSkeleton: React.FC = () => (
  <div className="w-full flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-4 md:px-5 md:py-5 animate-pulse">
    <div className="min-w-0 flex-1">
      <div className="h-4 w-48 bg-zinc-800 rounded mb-2" />
      <div className="h-3 w-24 bg-zinc-800 rounded" />
    </div>

    <div className="flex items-center gap-3 flex-shrink-0">
      <div className="h-4 w-20 bg-zinc-800 rounded" />
      <div className="h-5 w-5 bg-zinc-800 rounded-full" />
    </div>
  </div>
);

type EmptyStateProps = {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
};

const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon
}) => (
  <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-6 text-center space-y-3">
    <div className="flex justify-center">
      <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center">
        {icon}
      </div>
    </div>

    <div className="space-y-1">
      <p className="text-white font-semibold text-sm tracking-tight">
        {title}
      </p>
      {description && (
        <p className="text-zinc-400 text-xs font-bold uppercase tracking-wide">
          {description}
        </p>
      )}
    </div>

    {actionLabel && onAction && (
      <button
        onClick={onAction}
        className="w-full bg-zinc-900 border border-zinc-800 text-white font-semibold py-3 rounded-xl text-xs hover:border-amber-500/40"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface BusySlot {
  barber_id: string;
  barber: string;
  date: string;
  time: string;
  duration: number;
}

const BookingFlow: React.FC<BookingFlowProps> = ({ onComplete }) => {
  const {
    addAppointment,
    fetchAppointments,
    reservingSlots,
    checkCustomerSubscription,
  } = useBooking();

  // Horários ocupados da barbearia (RPC get_busy_slots: sem nomes/telefones de outros clientes)
  const [busySlots, setBusySlots] = useState<BusySlot[]>([]);

  const loadBusySlots = useCallback(async (barbershopId: string): Promise<BusySlot[] | null> => {
    const { data, error } = await supabase.rpc('get_busy_slots', { p_barbershop_id: barbershopId });
    if (error) {
      console.error('❌ Erro ao carregar horários ocupados:', error);
      return null;
    }
    const slots = (data as BusySlot[]) || [];
    setBusySlots(slots);
    return slots;
  }, []);

  // Aviso exibido quando o horário escolhido foi ocupado por outra pessoa
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [checkingSlot, setCheckingSlot] = useState(false);
  // Enquanto o próprio agendamento está sendo gravado, a atualização da lista não deve acusar conflito
  const submittingRef = useRef(false);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  // Licença da barbearia (com 3 dias de tolerância): fora dela o banco recusa agendamentos de clientes
  const [acceptsBookings, setAcceptsBookings] = useState<boolean | null>(null);

  const [currentBarbershopId, setCurrentBarbershopId] = useState<string | null>(null);
  const [availableBarbers, setAvailableBarbers] = useState<Barber[]>([]);
  const [availableServices, setAvailableServices] = useState<Service[]>([]);

  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);

  // Pix no agendamento (chave da própria barbearia). O valor de cada agendamento vem do banco.
  const [shopPix, setShopPix] = useState<(ShopPix & { mode: 'optional' | 'deposit'; percent: number }) | null>(null);
  const [bookedPix, setBookedPix] = useState<{
    id: string; due: number; required: boolean; reportedAt: string | null; paidAt: string | null;
  } | null>(null);

  const [shopSettings, setShopSettings] = useState<{
    is_closed: boolean;
    opening_time: string;
    closing_time: string;
  } | null>(null);

  const [selectedServices, setSelectedServices] = useState<Service[]>([]);
  const [selectedBarber, setSelectedBarber] = useState<Barber | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // ✅ NOVO: Estado para identificar se é assinante
  const [isSubscriber, setIsSubscriber] = useState(false);
  const [subscriberInfo, setSubscriberInfo] = useState<{
    planName: string;
    remainingServices: number;
    willUseSubscription: boolean;
  } | null>(null);

  // ✅ NOVO: Estado para loading da verificação de assinante
  const [checkingSubscriber, setCheckingSubscriber] = useState(false);

  // ✅ PREMIUM: estados de UI do Step 1 (serviços)
  const [serviceQuery, setServiceQuery] = useState('');
  const [showAllServices, setShowAllServices] = useState(false);
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory>('Todos');

  const normalizeText = (text: string) =>
    (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const getServiceCategory = (serviceName: string): ServiceCategory => {
    const n = normalizeText(serviceName);

    // Heurística simples e eficaz (sem precisar de campo "category" no banco)
    if (/(combo|completo|corte\s*\+\s*barba|barba\s*\+\s*corte)/.test(n)) return 'Combo';
    if (/(sobrancelha|design|eyebrow)/.test(n)) return 'Sobrancelha';
    if (/(barba|bigode|pezinho\s*da\s*barba)/.test(n)) return 'Barba';
    if (/(infantil|crianca|criança|kids)/.test(n)) return 'Infantil';
    if (/(luzes|reflexo|progressiva|quimica|química|alisamento|tintura|coloracao|coloração|platinado)/.test(n)) return 'Químicos';
    if (/(corte|degrade|degradê|máquina|maquina|tesoura|navalha|acabamento|pezinho)/.test(n)) return 'Corte';

    return 'Outros';
  };

  const categoryOrder: ServiceCategory[] = [
    'Todos',
    'Corte',
    'Barba',
    'Combo',
    'Sobrancelha',
    'Químicos',
    'Infantil',
    'Outros'
  ];

  const scoreService = (s: Service) => {
    // Heurística de “popularidade”: combos e corte/barba sobem
    const name = normalizeText(s.name);
    let score = 0;

    if (name.includes('combo') || name.includes('completo')) score += 30;
    if (name.includes('corte')) score += 20;
    if (name.includes('barba')) score += 15;
    if (name.includes('sobrancelha')) score += 8;
    if (name.includes('pezinho') || name.includes('acabamento')) score += 6;

    // Leve preferência por serviços com preço preenchido (evita aparecer “R$ 0” como top)
    const price = Number(s.price) || 0;
    score += Math.min(price / 10, 10);

    return score;
  };

  const getBrasiliaDateTime = () => {
    const now = new Date();

    const dateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);

    const timeStr = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(now);

    return { dateStr, timeStr };
  };

  useEffect(() => {
    async function loadBookingData() {
      setLoading(true);
      try {
        const slug = window.location.pathname.split('/')[1];
        const { data: barbershop } = await supabase
          .from('barbershops')
          .select('id, phone, pix_mode, pix_deposit_percent, pix_key, pix_name, pix_city')
          .eq('slug', slug)
          .single();

        if (barbershop) {
          setCurrentBarbershopId(barbershop.id);
          setShopPix(
            (barbershop.pix_mode === 'optional' || barbershop.pix_mode === 'deposit')
              && barbershop.pix_key && barbershop.pix_name && barbershop.pix_city
              ? {
                  mode: barbershop.pix_mode,
                  percent: barbershop.pix_deposit_percent,
                  pix_key: barbershop.pix_key,
                  pix_name: barbershop.pix_name,
                  pix_city: barbershop.pix_city,
                }
              : null,
          );
          loadBusySlots(barbershop.id);
          const [barbersRes, servicesRes, settingsRes, acceptsRes] = await Promise.all([
            supabase.rpc('get_shop_barbers', { p_barbershop_id: barbershop.id }),
            supabase.from('services').select(SERVICE_COLUMNS).eq('barbershop_id', barbershop.id).order('name'),
            supabase.from('barbershop_settings').select('is_closed, opening_time, closing_time').eq('barbershop_id', barbershop.id).maybeSingle(),
            supabase.rpc('shop_accepts_bookings', { p_barbershop: barbershop.id }),
          ]);
          setAcceptsBookings(acceptsRes.error ? null : acceptsRes.data !== false);

          if (barbersRes.data) {
            setAvailableBarbers(barbersRes.data.map((b): Barber => ({
              id: b.id,
              name: b.name,
              photo: b.photo,
              work_days: (b.work_days ?? null) as Record<string, WorkDay> | null,
            })));
          }
          if (servicesRes.data) setAvailableServices(servicesRes.data);
          if (settingsRes.data) setShopSettings(settingsRes.data);
        }
      } catch (err) {
        console.error("❌ Erro ao carregar dados:", err);
      } finally {
        setLoading(false);
      }
    }
    loadBookingData();
  }, []);

  // ✅ NOVO: Efeito para verificar se é assinante quando o telefone é preenchido
  useEffect(() => {
    async function verifySubscriber() {
      if (customerPhone.length >= 14 && currentBarbershopId) {
        setCheckingSubscriber(true);
        try {
          const subscription = await checkCustomerSubscription(customerPhone);

          if (subscription) {
            setIsSubscriber(true);
            setSubscriberInfo({
              planName: subscription.plan_name,
              remainingServices: subscription.remaining_services,
              willUseSubscription: false
            });
          } else {
            setIsSubscriber(false);
            setSubscriberInfo(null);
          }
        } catch (error) {
          console.error('❌ Erro ao verificar assinante:', error);
          setIsSubscriber(false);
          setSubscriberInfo(null);
        } finally {
          setCheckingSubscriber(false);
        }
      } else {
        setIsSubscriber(false);
        setSubscriberInfo(null);
      }
    }

    const timeout = setTimeout(verifySubscriber, 500);
    return () => clearTimeout(timeout);
  }, [customerPhone, currentBarbershopId, checkCustomerSubscription]);

  const totalDuration = selectedServices.reduce((acc, s) => acc + parseDurationMinutes(s.duration, 0), 0);

  const totalPrice = selectedServices.reduce((acc, s) => acc + Number(s.price), 0);

  const timeToMinutes = (t: string) => {
    if (!t) return 0;
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };

  // Atualiza os horários ocupados sempre que o cliente troca de dia
  useEffect(() => {
    if (currentBarbershopId && selectedDate) loadBusySlots(currentBarbershopId);
  }, [currentBarbershopId, selectedDate, loadBusySlots]);

  const isRangeOccupied = (date: string, startTime: string, barberName: string, duration: number, slots: BusySlot[] = busySlots) => {
    const startMin = timeToMinutes(startTime);
    const endMin = startMin + duration;

    return slots.some(app => {
      if (app.date !== date || app.barber !== barberName) return false;

      const appStart = timeToMinutes(app.time);
      const appDuration = typeof app.duration === 'string' ? parseInt(app.duration) : (app.duration || 30);
      const appEnd = appStart + appDuration;

      const hasCollision = (startMin < appEnd && endMin > appStart);
      return hasCollision;
    });
  };

  // Nas etapas de horário e de dados, mantém a lista de ocupados atualizada
  // (a cada 15s e ao voltar para a aba), já que outro cliente pode reservar no meio tempo
  useEffect(() => {
    if (!currentBarbershopId || (step !== 3 && step !== 4)) return;
    const refresh = () => { if (!submittingRef.current) loadBusySlots(currentBarbershopId); };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentBarbershopId, step, loadBusySlots]);

  // Se o horário escolhido acabou de ser ocupado, desmarca e avisa (voltando da etapa de dados, se preciso)
  useEffect(() => {
    if (submittingRef.current || (step !== 3 && step !== 4)) return;
    if (!selectedTime || !selectedDate || !selectedBarber) return;
    if (!isRangeOccupied(selectedDate, selectedTime, selectedBarber.name, totalDuration)) return;
    setSlotNotice(`O horário ${selectedTime} acabou de ser reservado por outra pessoa. Escolha outro horário.`);
    setSelectedTime('');
    if (step === 4) setStep(3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busySlots]);

  // Confere o horário com dados frescos antes de ir para a etapa de dados
  const goToDetailsStep = async () => {
    if (!currentBarbershopId || !selectedBarber || !selectedTime) return;
    setCheckingSlot(true);
    const fresh = await loadBusySlots(currentBarbershopId);
    setCheckingSlot(false);
    if (fresh && isRangeOccupied(selectedDate, selectedTime, selectedBarber.name, totalDuration, fresh)) {
      setSlotNotice(`O horário ${selectedTime} acabou de ser reservado por outra pessoa. Escolha outro horário.`);
      setSelectedTime('');
      return;
    }
    setSlotNotice(null);
    setStep(4);
  };

  const isSlotReserving = (barberId: string, date: string, time: string) => {
    const slotKey = `${barberId}-${date}-${time}`;
    return reservingSlots.has(slotKey);
  };

  const handleFinalizeBooking = async () => {
    if (!selectedBarber || !currentBarbershopId) {
      console.warn("⚠️ [Booking] Tentativa de finalizar sem barbeiro ou ID da barbearia.");
      return;
    }

    // Conflito de horário, preço e crédito do plano são validados pela RPC create_appointment_safe
    if (isSubscriber && subscriberInfo?.willUseSubscription) {
      const freshSubscription = await checkCustomerSubscription(customerPhone);

      if (!freshSubscription || freshSubscription.remaining_services <= 0) {
        notify('⚠️ Seu plano não possui mais créditos disponíveis neste mês. O agendamento será feito no valor normal.');
        setSubscriberInfo(prev => prev ? { ...prev, willUseSubscription: false } : null);
      }
    }

    const finalPrice = isSubscriber && subscriberInfo?.willUseSubscription ? 0 : totalPrice;

    const newBooking = {
      customerName,
      customerPhone,
      service: selectedServices.map(s => s.name).join(', '),
      barber: selectedBarber.name,
      date: selectedDate,
      time: selectedTime,
      barber_id: selectedBarber.id,
      price: finalPrice,
      original_price: totalPrice,
      status: 'pendente' as const,
      barbershop_id: currentBarbershopId,
      duration: totalDuration,
      created_by_admin: false,
      payment_method: isSubscriber && subscriberInfo?.willUseSubscription ? 'plano' : undefined
    };

    submittingRef.current = true;
    const result = await addAppointment(newBooking as any);

    if (result.success) {
      // O crédito do plano é debitado pela própria RPC, na mesma transação do agendamento
      setSendingWhatsApp(true);
      setBookedPix(null);

      try {
        // Valor do Pix calculado pelo banco para este agendamento (sinal ou valor total)
        if (shopPix && result.appointment_id) {
          const { data: pixRow } = await supabase
            .from('appointments')
            .select('pix_due, pix_required, pix_reported_at, pix_paid_at')
            .eq('id', result.appointment_id)
            .maybeSingle();
          if (pixRow?.pix_due && Number(pixRow.pix_due) > 0) {
            setBookedPix({
              id: result.appointment_id,
              due: Number(pixRow.pix_due),
              required: pixRow.pix_required,
              reportedAt: pixRow.pix_reported_at,
              paidAt: pixRow.pix_paid_at,
            });
          }
        }

        await Promise.all([fetchAppointments(currentBarbershopId), loadBusySlots(currentBarbershopId)]);

        // A mensagem e os números são montados na edge function a partir do banco
        if (APPOINTMENT_WHATSAPP_ENABLED && result.appointment_id) {
          const { error: funcError } = await supabase.functions.invoke('send-whatsapp', {
            body: { appointmentId: result.appointment_id, type: 'created' }
          });

          if (funcError) {
            console.error("❌ Erro detalhado da Function:", funcError);
          }
        }

      } catch (err) {
        console.error('💥 Falha crítica ao chamar Edge Function:', err);
      } finally {
        setSendingWhatsApp(false);
        setStep(5);
        submittingRef.current = false;
      }
    } else {
      submittingRef.current = false;
      console.error("❌ Erro ao salvar agendamento:", result.error);
      await loadBusySlots(currentBarbershopId);
      setSlotNotice(result.error || 'Erro ao criar agendamento. Tente novamente.');
      setSelectedTime('');
      setStep(3);
    }
  };

  const formatPhone = (value: string) => {
    if (!value) return "";
    value = value.replace(/\D/g, "");
    value = value.replace(/(\d{2})(\d)/, "($1) $2");
    value = value.replace(/(\d{5})(\d)/, "$1-$2");
    return value.substring(0, 15);
  };

  // ✅ PREMIUM: derivados do Step 1
  const servicesCount = availableServices.length;
  const FEATURED_LIMIT = 8;
  const hasTooManyServices = servicesCount > FEATURED_LIMIT;


  const availableCategories: ServiceCategory[] = useMemo(() => {
    const set = new Set<ServiceCategory>();
    availableServices.forEach(s => set.add(getServiceCategory(s.name)));
    const present = categoryOrder.filter(c => c === 'Todos' || set.has(c));
    return present.length ? present : ['Todos'];
  }, [availableServices]);

  const filteredServices = useMemo(() => {
    const q = normalizeText(serviceQuery);

    return availableServices
      .filter(s => {
        if (serviceCategory === 'Todos') return true;
        return getServiceCategory(s.name) === serviceCategory;
      })
      .filter(s => {
        if (!q) return true;
        return normalizeText(s.name).includes(q);
      });
  }, [availableServices, serviceQuery, serviceCategory]);

  const featuredServices = useMemo(() => {
    const q = normalizeText(serviceQuery);
    if (q) return filteredServices;

    const sorted = [...filteredServices].sort((a, b) => scoreService(b) - scoreService(a));
    return sorted.slice(0, FEATURED_LIMIT);
  }, [filteredServices, serviceQuery]);

  const servicesToRender = useMemo(() => {
    const q = normalizeText(serviceQuery);
    if (q) return filteredServices;
    if (showAllServices || !hasTooManyServices) return filteredServices; // Adicione: || !hasTooManyServices
    return featuredServices;
  }, [filteredServices, featuredServices, showAllServices, serviceQuery, hasTooManyServices]);
  useEffect(() => {
    setShowAllServices(false);
  }, [serviceCategory]);

  // ✅ IMPORTANTE: mantém skeleton no Step 1 (em vez de travar na tela de loading)
  if (loading && step !== 1) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="animate-spin text-amber-500" size={32} />
        <p className="text-sm text-zinc-400">Carregando agenda…</p>
      </div>
    );
  }

  if (step < 5 && (acceptsBookings === false || shopSettings?.is_closed)) {
    const slug = window.location.pathname.split('/')[1];
    return (
      <div className="w-full max-w-xl mx-auto px-4 pt-16 text-center space-y-4">
        <span className="mx-auto h-14 w-14 rounded-full bg-zinc-800 flex items-center justify-center">
          <AlertTriangle size={26} className="text-amber-400" />
        </span>
        <h2 className="text-xl font-semibold tracking-tight text-white">Agendamento online indisponível</h2>
        <p className="text-sm text-zinc-400">
          {shopSettings?.is_closed
            ? 'A barbearia está fechada temporariamente.'
            : 'Esta barbearia não está recebendo agendamentos online no momento.'}
          {' '}Entre em contato direto com ela para marcar seu horário.
        </p>
        <a href={`/${slug}`} className="inline-block text-sm font-medium text-amber-400 hover:text-amber-300">Voltar para a página da barbearia</a>
      </div>
    );
  }

  const usingPlan = !!(isSubscriber && subscriberInfo?.willUseSubscription);
  const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const formatLongDate = (iso: string) =>
    new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const initials = (name: string) =>
    name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('');

  const StepHeader = ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div className="space-y-1">
      <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-white">{title}</h2>
      {subtitle && <p className="text-sm text-zinc-400">{subtitle}</p>}
    </div>
  );

  // Barra de ações fixa no rodapé (o botão principal nunca some atrás da lista)
  const ActionBar = ({ children }: { children: React.ReactNode }) => (
    <div className="sticky bottom-0 -mx-4 px-4 pt-6 pb-4 bg-gradient-to-t from-zinc-950 via-zinc-950/95 to-transparent">
      <div className="flex gap-3">{children}</div>
    </div>
  );

  const backButtonClass = 'h-12 px-5 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-semibold hover:bg-zinc-700 transition-colors';
  const primaryButtonClass =
    'flex-1 h-12 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 transition-colors ' +
    'disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2';

  // Resumo do que já foi escolhido (aparece a partir da etapa 2)
  const Summary = () => {
    if (!selectedServices.length) return null;
    const parts = [
      selectedServices.map(s => s.name).join(', '),
      selectedBarber?.name,
      selectedDate && selectedTime ? `${new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} · ${selectedTime}` : null,
    ].filter(Boolean);
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
        <p className="text-sm text-zinc-300 truncate">{parts.join(' · ')}</p>
        <p className="text-sm font-semibold text-white tabular-nums flex-shrink-0">
          {usingPlan ? 'Plano' : brl(totalPrice)}
        </p>
      </div>
    );
  };

  const renderStep1 = () => {
    const hasActiveFilters =
      normalizeText(serviceQuery).length > 0 || (serviceCategory && serviceCategory !== 'Todos');

    return (
      <div className="space-y-5 animate-in fade-in duration-200">
        <StepHeader title="O que vamos fazer?" subtitle="Escolha o serviço que você quer agendar." />

        {hasTooManyServices && (
          <input
            value={serviceQuery}
            onChange={(e) => {
              setServiceQuery(e.target.value);
              setShowAllServices(false);
            }}
            placeholder={`Buscar entre ${servicesCount} serviços`}
            aria-label="Buscar serviço"
            className="w-full h-12 rounded-xl bg-zinc-900 border border-zinc-800 px-4 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/70 focus:outline-none"
          />
        )}

        {hasTooManyServices && availableCategories.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide -mx-4 px-4">
            {availableCategories.map(cat => {
              const active = serviceCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setServiceCategory(cat)}
                  className={`flex-shrink-0 h-9 px-4 rounded-full border text-sm font-medium transition-colors ${active
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'}`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {hasTooManyServices && !showAllServices && !normalizeText(serviceQuery) && (
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Mais procurados</p>
        )}

        <div className={`grid grid-cols-1 gap-2 ${hasTooManyServices ? 'max-h-[52vh] overflow-y-auto pr-1 custom-scrollbar' : ''}`}>
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => <ServiceCardSkeleton key={i} />)
          ) : (
            <>
              {servicesToRender.map(service => {
                const isSelected = selectedServices[0]?.id === service.id;
                return (
                  <button
                    key={service.id}
                    onClick={() => setSelectedServices(isSelected ? [] : [service])}
                    aria-pressed={isSelected}
                    className={`w-full flex items-center gap-4 rounded-xl border px-4 py-4 text-left transition-colors ${isSelected
                      ? 'bg-amber-500/10 border-amber-500/70'
                      : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'}`}
                  >
                    <span className={`h-5 w-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${isSelected ? 'border-amber-500 bg-amber-500' : 'border-zinc-600'}`}>
                      {isSelected && <Check size={12} className="text-zinc-950" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-white truncate">{service.name}</span>
                      <span className="block text-sm text-zinc-500">{service.duration}</span>
                    </span>
                    <span className="font-semibold text-white tabular-nums flex-shrink-0">{brl(Number(service.price))}</span>
                  </button>
                );
              })}

              {servicesToRender.length === 0 && (
                <EmptyState
                  icon={<AlertTriangle size={18} className="text-amber-500" />}
                  title="Nenhum serviço encontrado"
                  description={hasActiveFilters ? 'Tente outro termo ou limpe os filtros.' : 'Esta barbearia ainda não cadastrou serviços.'}
                  actionLabel={hasActiveFilters ? 'Limpar filtros' : undefined}
                  onAction={hasActiveFilters ? () => { setServiceQuery(''); setServiceCategory('Todos'); setShowAllServices(false); } : undefined}
                />
              )}
            </>
          )}
        </div>

        {hasTooManyServices && !normalizeText(serviceQuery) && !loading && (
          <button
            onClick={() => setShowAllServices(v => !v)}
            className="w-full h-11 rounded-xl border border-zinc-800 text-sm font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
          >
            {showAllServices ? 'Ver menos' : `Ver todos os serviços (${filteredServices.length})`}
          </button>
        )}

        <ActionBar>
          <button disabled={loading || selectedServices.length === 0} onClick={() => setStep(2)} className={primaryButtonClass}>
            Continuar
          </button>
        </ActionBar>
      </div>
    );
  };

  const renderStep2 = () => (
    <div className="space-y-5 animate-in fade-in duration-200">
      <StepHeader title="Qual profissional?" subtitle="Escolha com quem você quer ser atendido." />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {availableBarbers.map(barber => {
          const active = selectedBarber?.id === barber.id;
          return (
            <button
              key={barber.id}
              onClick={() => setSelectedBarber(barber)}
              aria-pressed={active}
              className={`flex flex-col items-center gap-3 rounded-2xl border p-5 transition-colors ${active
                ? 'bg-amber-500/10 border-amber-500/70'
                : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'}`}
            >
              {barber.photo ? (
                <img src={barber.photo} alt="" className="h-16 w-16 rounded-full object-cover border border-zinc-700" />
              ) : (
                <span className={`h-16 w-16 rounded-full flex items-center justify-center text-lg font-semibold ${active ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-200'}`}>
                  {initials(barber.name)}
                </span>
              )}
              <span className="text-sm font-medium text-white text-center">{barber.name}</span>
            </button>
          );
        })}
      </div>
      <ActionBar>
        <button onClick={() => setStep(1)} className={backButtonClass}>Voltar</button>
        <button disabled={!selectedBarber} onClick={() => setStep(3)} className={primaryButtonClass}>Próximo</button>
      </ActionBar>
    </div>
  );

  const renderStep3 = () => {
    const { dateStr: todayStr, timeStr: brasiliaTime } = getBrasiliaDateTime();
    const [nowH, nowM] = brasiliaTime.split(':').map(Number);
    const currentTotalMinutes = nowH * 60 + nowM;

    // horários do dia escolhido, já filtrados pelo expediente da loja e do profissional
    type Slot = { time: string; disabled: boolean; reserving: boolean };
    const slots: Slot[] = [];
    if (selectedDate && selectedBarber) {
      const dayConfig = selectedBarber.work_days?.[new Date(selectedDate + 'T12:00:00').getDay().toString()];
      if (dayConfig?.active) {
        const shopOpenMin = shopSettings ? timeToMinutes(shopSettings.opening_time) : 0;
        const shopCloseMin = shopSettings ? timeToMinutes(shopSettings.closing_time) : 1440;
        const barberStart = timeToMinutes(dayConfig.start);
        const barberEnd = timeToMinutes(dayConfig.end);
        for (let i = 0; i < 24 * 4; i++) {
          const timeStr = `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
          const slotMin = timeToMinutes(timeStr);
          if (slotMin < shopOpenMin || slotMin + totalDuration > shopCloseMin) continue;
          if (slotMin < barberStart || slotMin + totalDuration > barberEnd) continue;
          if (selectedDate === todayStr && slotMin <= currentTotalMinutes) continue; // já passou: nem mostra
          const occupied = isRangeOccupied(selectedDate, timeStr, selectedBarber.name, totalDuration);
          const reserving = isSlotReserving(selectedBarber.id, selectedDate, timeStr);
          slots.push({ time: timeStr, disabled: occupied || reserving, reserving });
        }
      }
    }
    const groups = [
      { label: 'Manhã', items: slots.filter(s => timeToMinutes(s.time) < 12 * 60) },
      { label: 'Tarde', items: slots.filter(s => timeToMinutes(s.time) >= 12 * 60 && timeToMinutes(s.time) < 18 * 60) },
      { label: 'Noite', items: slots.filter(s => timeToMinutes(s.time) >= 18 * 60) },
    ].filter(g => g.items.length > 0);
    const freeCount = slots.filter(s => !s.disabled).length;

    return (
      <div className="space-y-5 animate-in fade-in duration-200">
        <StepHeader title="Escolha o horário" subtitle={selectedBarber ? `Agenda de ${selectedBarber.name}` : undefined} />

        {slotNotice && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
            <span>{slotNotice}</span>
          </div>
        )}

        {/* Datas */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide -mx-4 px-4">
          {Array.from({ length: 30 }, (_, i) => {
            const [year, month, day] = todayStr.split('-').map(Number);
            const d = new Date(year, month - 1, day);
            d.setDate(d.getDate() + i);
            const weekday = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
            const monthName = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
            const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const isWorkingDay = selectedBarber?.work_days?.[d.getDay().toString()]?.active;
            const active = selectedDate === value;

            return (
              <button
                key={i}
                disabled={!isWorkingDay}
                onClick={() => { setSelectedDate(value); setSelectedTime(''); setSlotNotice(null); }}
                aria-pressed={active}
                aria-label={d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                className={`flex-shrink-0 w-16 py-3 rounded-xl border transition-colors flex flex-col items-center gap-0.5 ${active
                  ? 'bg-amber-500 border-amber-500 text-zinc-950'
                  : isWorkingDay
                    ? 'bg-zinc-900/60 border-zinc-800 text-white hover:border-zinc-700'
                    : 'bg-transparent border-zinc-900 text-zinc-700 cursor-not-allowed'}`}
              >
                <span className={`text-xs capitalize ${active ? 'text-zinc-950/70' : 'text-zinc-500'}`}>{i === 0 ? 'Hoje' : weekday}</span>
                <span className="text-lg font-semibold leading-none tabular-nums">{d.getDate()}</span>
                <span className={`text-xs ${active ? 'text-zinc-950/70' : 'text-zinc-500'}`}>{monthName}</span>
              </button>
            );
          })}
        </div>

        {!selectedDate && (
          <p className="text-sm text-zinc-500">Escolha um dia para ver os horários livres.</p>
        )}

        {selectedDate && (
          <div className="space-y-5">
            <p className="text-sm text-zinc-400">
              <span className="inline-block first-letter:uppercase">{formatLongDate(selectedDate)}</span>
              {' · '}
              {freeCount === 0 ? 'nenhum horário livre' : `${freeCount} ${freeCount === 1 ? 'horário livre' : 'horários livres'}`}
            </p>

            {groups.map(group => (
              <div key={group.label} className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{group.label}</p>
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {group.items.map(slot => {
                    const active = selectedTime === slot.time;
                    return (
                      <button
                        key={slot.time}
                        disabled={slot.disabled}
                        onClick={() => { setSelectedTime(slot.time); setSlotNotice(null); }}
                        aria-pressed={active}
                        title={slot.disabled ? 'Horário ocupado' : undefined}
                        className={`h-11 rounded-lg border text-sm font-medium tabular-nums transition-colors ${active
                          ? 'bg-amber-500 border-amber-500 text-zinc-950'
                          : slot.disabled
                            ? 'border-transparent bg-zinc-900/30 text-zinc-700 line-through cursor-not-allowed'
                            : 'bg-zinc-900/60 border-zinc-800 text-zinc-100 hover:border-amber-500/60'}`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedDate && currentBarbershopId && (
          <WaitlistPrompt
            key={`${selectedDate}-${selectedBarber?.id ?? ''}`}
            barbershopId={currentBarbershopId}
            barberId={selectedBarber?.id ?? null}
            barberName={selectedBarber?.name}
            date={selectedDate}
          />
        )}

        <ActionBar>
          <button onClick={() => setStep(2)} className={backButtonClass}>Voltar</button>
          <button disabled={!selectedDate || !selectedTime || checkingSlot} onClick={goToDetailsStep} className={primaryButtonClass}>
            {checkingSlot ? <><Loader2 size={16} className="animate-spin" /> Verificando…</> : 'Próximo'}
          </button>
        </ActionBar>
      </div>
    );
  };

  const inputBase =
    'w-full h-12 rounded-xl bg-zinc-900 border px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors';

  const renderStep4 = () => (
    <div className="space-y-5 animate-in fade-in duration-200">
      <StepHeader title="Seus dados" subtitle={APPOINTMENT_WHATSAPP_ENABLED
        ? 'Usamos seu WhatsApp para confirmar e lembrar do horário.'
        : 'Usamos seu WhatsApp para lembrar do horário.'} />

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="booking-name" className="text-sm font-medium text-zinc-300">Nome</label>
          <input
            id="booking-name"
            type="text"
            autoComplete="name"
            placeholder="Nome Completo"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className={`${inputBase} border-zinc-800 focus:border-amber-500/70`}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="booking-phone" className="text-sm font-medium text-zinc-300">WhatsApp</label>
          <div className="relative">
            <input
              id="booking-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="WhatsApp"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(formatPhone(e.target.value))}
              className={`${inputBase} pr-12 ${isSubscriber ? 'border-violet-500/60' : 'border-zinc-800 focus:border-amber-500/70'}`}
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2">
              {checkingSubscriber && <Loader2 size={18} className="animate-spin text-zinc-400" />}
              {!checkingSubscriber && isSubscriber && <Crown size={18} className="text-violet-400" />}
            </span>
          </div>
        </div>

        {isSubscriber && subscriberInfo && (
          <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-violet-300">
                <Crown size={16} /> Assinante {subscriberInfo.planName}
              </p>
              <p className="text-sm text-violet-300 tabular-nums">
                {subscriberInfo.remainingServices} {subscriberInfo.remainingServices === 1 ? 'crédito' : 'créditos'}
              </p>
            </div>

            {subscriberInfo.remainingServices > 0 ? (
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subscriberInfo.willUseSubscription}
                  onChange={() => setSubscriberInfo({ ...subscriberInfo, willUseSubscription: !subscriberInfo.willUseSubscription })}
                  className="h-5 w-5 rounded accent-violet-500"
                />
                <span className="text-sm text-zinc-200">Usar 1 crédito do plano neste agendamento (sem custo)</span>
              </label>
            ) : (
              <p className="text-sm text-red-300">Você já usou todos os créditos do plano este mês.</p>
            )}
          </div>
        )}
      </div>

      <Summary />

      {shopPix && !usingPlan && totalPrice > 0 && (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          {shopPix.mode === 'deposit'
            ? <>Esta barbearia pede um sinal de {shopPix.percent}% ({brl(Math.round(totalPrice * shopPix.percent) / 100)}) pelo Pix para garantir o horário. O código aparece na próxima tela.</>
            : <>Você pode pagar adiantado pelo Pix na próxima tela, se quiser.</>}
        </p>
      )}

      <ActionBar>
        <button onClick={() => setStep(3)} className={backButtonClass}>Voltar</button>
        <button
          disabled={customerName.length < 3 || customerPhone.length < 14 || sendingWhatsApp || checkingSubscriber}
          onClick={handleFinalizeBooking}
          className={primaryButtonClass}
        >
          {sendingWhatsApp ? <><Loader2 className="animate-spin" size={16} /> Finalizando…</> : usingPlan ? 'Finalizar com plano' : 'Finalizar'}
        </button>
      </ActionBar>
    </div>
  );

  const renderStep5 = () => (
    <div className="space-y-6 py-6 animate-in fade-in zoom-in-95 duration-300">
      <div className="text-center space-y-3">
        <span className="mx-auto h-16 w-16 rounded-full bg-emerald-500/15 flex items-center justify-center">
          <CheckCircle2 size={36} className="text-emerald-400" />
        </span>
        <h2 className="text-2xl font-semibold tracking-tight text-white">
          {bookedPix?.required ? 'Horário reservado!' : 'Agendado!'}
        </h2>
        <p className="text-sm text-zinc-400">
          {bookedPix?.required
            ? 'Pague o sinal pelo Pix abaixo para garantir o horário.'
            : APPOINTMENT_WHATSAPP_ENABLED
              ? 'Você vai receber a confirmação no WhatsApp.'
              : 'Seu horário está salvo em Meus agendamentos.'}
        </p>
      </div>

      {bookedPix && shopPix && (
        <PixPayment
          shop={shopPix}
          appointmentId={bookedPix.id}
          amount={bookedPix.due}
          required={bookedPix.required}
          reportedAt={bookedPix.reportedAt}
          paidAt={bookedPix.paidAt}
        />
      )}

      <dl className="rounded-2xl border border-zinc-800 bg-zinc-900/60 divide-y divide-zinc-800">
        {[
          ['Serviço', selectedServices.map(s => s.name).join(', ')],
          ['Profissional', selectedBarber?.name ?? ''],
          ['Data', selectedDate ? formatLongDate(selectedDate) : ''],
          ['Horário', selectedTime],
          ...(usingPlan ? [['Plano', subscriberInfo?.planName ?? '']] : []),
        ].map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 px-5 py-3.5">
            <dt className="text-sm text-zinc-500">{label}</dt>
            <dd className="text-sm font-medium text-white text-right first-letter:uppercase">{value}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <dt className="text-sm text-zinc-400">Total</dt>
          <dd className="text-lg font-semibold text-white tabular-nums">
            {usingPlan ? <span><span className="line-through text-zinc-500 text-sm mr-2">{brl(totalPrice)}</span>{brl(0)}</span> : brl(totalPrice)}
          </dd>
        </div>
      </dl>

      <button onClick={onComplete} className={`${primaryButtonClass} w-full`}>
        Concluir
      </button>
    </div>
  );

  const STEPS = ['Serviço', 'Profissional', 'Horário', 'Seus dados'];

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-6 md:pt-10 overflow-x-hidden">
      {step <= 4 && (
        <div className="mb-6 space-y-3">
          <ol className="flex items-center gap-2" aria-label="Etapas do agendamento">
            {STEPS.map((label, i) => {
              const n = i + 1;
              const done = step > n;
              const current = step === n;
              return (
                <li key={label} className="flex-1" aria-current={current ? 'step' : undefined}>
                  <div className={`h-1 rounded-full ${done || current ? 'bg-amber-500' : 'bg-zinc-800'}`} />
                  <p className={`mt-2 text-xs ${current ? 'text-white font-medium' : 'text-zinc-500'} hidden sm:block`}>{label}</p>
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-zinc-500 sm:hidden">Etapa {step} de 4 · {STEPS[step - 1]}</p>
          {step >= 2 && <Summary />}
        </div>
      )}
      {step === 1 && renderStep1()}
      {step === 2 && renderStep2()}
      {step === 3 && renderStep3()}
      {step === 4 && renderStep4()}
      {step === 5 && renderStep5()}
    </div>
  );
};

export default BookingFlow;
