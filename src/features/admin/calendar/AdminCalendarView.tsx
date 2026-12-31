import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import {
  Plus,
  User,
  Clock,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Calendar as CalendarIcon,
  XCircle,
  Navigation,
  Crown,
  QrCode
} from 'lucide-react';
import {
  addDays,
  startOfWeek,
  format,
  addWeeks,
  subWeeks,
  subDays
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  findNextFreeTime,
  isIntervalFree,
  minutesToTime,
  normalizeName as normalize,
  parseDurationMinutes,
  timeToMinutes,
  type BusyInterval,
} from '@/lib/schedule';
import type { Appointment, Barber, BookingDraft, Service, SubscriberInfo, ViewMode } from './types';
import AppointmentDetailsModal from './AppointmentDetailsModal';
import NewAppointmentModal from './NewAppointmentModal';
import { notify, confirmDialog } from '@/lib/dialog';

interface CalendarProps {
  barbers: Barber[];
  appointments: Appointment[];
  services: Service[];
  barbershopId: string;
  selectedDate?: Date;
  onSave: (newAppointment: any) => Promise<any>;
  onDelete: (appointmentId: string) => Promise<unknown>;
  onUpdate: (appointmentId: string, updates: any) => Promise<unknown>;
  onFinalize: (appointment: any) => void;
}

const useCurrentTime = () => {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return currentTime;
};

const AdminCalendarView: React.FC<CalendarProps> = ({
  barbers = [],
  appointments = [],
  services = [],
  barbershopId,
  selectedDate,
  onSave,
  onDelete,
  onUpdate,
  onFinalize
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [bookingDraft, setBookingDraft] = useState<BookingDraft | null>(null);
  const [selectedApp, setSelectedApp] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(false);
  const [draggingAppId, setDraggingAppId] = useState<string | null>(null);

  const [selectedBarberForWeek, setSelectedBarberForWeek] = useState<string>('');
  const [selectedBarberForDay, setSelectedBarberForDay] = useState<string>('');

  const [openingTime, setOpeningTime] = useState('08:00');
  const [closingTime, setClosingTime] = useState('20:00');


  // ✅ NOVO: Estado para armazenar mapa de assinantes (phone -> subscriber info)
  const [subscribersMap, setSubscribersMap] = useState<Map<string, SubscriberInfo>>(new Map());

  const currentTime = useCurrentTime();
  const currentTimeLineRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [isMobile, setIsMobile] = useState(false);

  const SLOT_HEIGHT_DESKTOP = 64;
  const SLOT_HEIGHT_MOBILE = 76;

  // ✅ NOVO: Buscar assinantes ativos
  useEffect(() => {
    const fetchSubscribers = async () => {
      if (!barbershopId) return;

      try {
        const { data, error } = await supabase
          .from('club_subscriptions')
          .select(`
            id,
            customer_id,
            status,
            plan:plan_id (
              name
            ),
            profiles:customer_id (
              phone
            ),
            usage:club_usage_history (
              id
            )
          `)
          .eq('barbershop_id', barbershopId)
          .eq('status', 'active');

        if (error) throw error;

        const map = new Map<string, SubscriberInfo>();

        data?.forEach(sub => {
          const customerPhone = sub.profiles?.phone;
          if (!customerPhone) return;

          const usedCount = sub.usage?.length || 0;
          const limit = 10; // Idealmente buscar do plano, mas vamos simplificar

          map.set(customerPhone.replace(/\D/g, ''), {
            id: sub.id,
            customer_id: sub.customer_id,
            plan_name: sub.plan?.name || 'Plano',
            remaining_services: Math.max(0, limit - usedCount)
          });
        });

        setSubscribersMap(map);
      } catch (error) {
        console.error('❌ Erro ao buscar assinantes:', error);
      }
    };

    fetchSubscribers();

    // Canal realtime para atualizações
    const channel = supabase
      .channel('subscribers-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'club_subscriptions',
          filter: `barbershop_id=eq.${barbershopId}`
        },
        () => {
          fetchSubscribers();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [barbershopId]);

  // ✅ NOVO: Função para verificar se um telefone é de assinante
  const isSubscriber = useCallback((phone?: string): boolean => {
    if (!phone || phone === 'Balcão') return false;
    const cleanPhone = phone.replace(/\D/g, '');
    return subscribersMap.has(cleanPhone);
  }, [subscribersMap]);

  // ✅ NOVO: Função para verificar se um agendamento usou plano
  const isPaidWithPlan = useCallback((appointment: Appointment): boolean => {
    return appointment.payment_method?.toLowerCase() === 'plano' ||
      appointment.payment_method?.toLowerCase() === 'pacote';
  }, []);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const fetchSettings = async () => {
      const { data, error } = await supabase
        .from('barbershop_settings')
        .select('opening_time, closing_time')
        .eq('barbershop_id', barbershopId)
        .maybeSingle();

      if (!error && data) {
        if (data.opening_time) setOpeningTime(String(data.opening_time).slice(0, 5));
        if (data.closing_time) setClosingTime(String(data.closing_time).slice(0, 5));
      }
    };
    if (barbershopId) fetchSettings();
  }, [barbershopId]);

  useEffect(() => {
    if (selectedDate) setCurrentDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    if (barbers.length > 0) {
      if (!selectedBarberForWeek) setSelectedBarberForWeek(barbers[0].name);
      if (!selectedBarberForDay) setSelectedBarberForDay(barbers[0].name);
    }
  }, [barbers, selectedBarberForWeek, selectedBarberForDay]);

  const timeSlots = useMemo(() => {
    const slots: string[] = [];
    const [startHour] = openingTime.split(':').map(Number);
    const [endHour] = closingTime.split(':').map(Number);

    for (let hour = startHour; hour <= endHour; hour++) {
      ['00', '15', '30', '45'].forEach(min => {
        if (hour === endHour && min !== '00') return;
        slots.push(`${hour.toString().padStart(2, '0')}:${min}`);
      });
    }
    return slots;
  }, [openingTime, closingTime]);

  const weekStart = useMemo(() => startOfWeek(currentDate, { weekStartsOn: 0 }), [currentDate]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const navigateNext = () =>
    setCurrentDate(viewMode === 'day' ? addDays(currentDate, 1) : addWeeks(currentDate, 1));
  const navigatePrev = () =>
    setCurrentDate(viewMode === 'day' ? subDays(currentDate, 1) : subWeeks(currentDate, 1));

  const isToday = useMemo(() => {
    return format(currentDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
  }, [currentDate]);

  const scrollToCurrentTime = useCallback(() => {
    if (currentTimeLineRef.current) {
      currentTimeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, []);

  const getCurrentTimePosition = useCallback(() => {
    const now = currentTime;
    const totalMinutesNow = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const openingMinutes = timeToMinutes(openingTime);

    const minutesSinceOpening = totalMinutesNow - openingMinutes;
    const slotIndex = Math.floor(minutesSinceOpening / 15);
    const minutesIntoSlot = minutesSinceOpening % 15;

    return { slotIndex, minutesIntoSlot };
  }, [currentTime, openingTime]);

  const getServiceDuration = useCallback((appointment: Appointment | null): number => {
    if (!appointment) return 30;

    if (appointment.duration != null && appointment.duration !== '') return parseDurationMinutes(appointment.duration);
    const serviceFromTable = services.find(s => normalize(s.name) === normalize(appointment.service));
    return parseDurationMinutes(serviceFromTable?.duration);
  }, [services]);

  const occupiedIntervals = useMemo(() => {
    const map = new Map<string, BusyInterval[]>();
    for (const app of appointments) {
      if (!app || app.status === 'cancelado') continue;
      const key = `${app.date}|${normalize(app.barber)}`;
      const startMinutes = timeToMinutes(app.time);
      const duration = getServiceDuration(app);
      const endMinutes = startMinutes + duration;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push({ start: startMinutes, end: endMinutes, appointmentId: app.id });
    }
    return map;
  }, [appointments, getServiceDuration]);

  const isTimeOccupied = useCallback((date: string, barberName: string, timeStr: string): boolean => {
    const key = `${date}|${normalize(barberName)}`;
    const intervals = occupiedIntervals.get(key);
    if (!intervals || intervals.length === 0) return false;

    const checkStart = timeToMinutes(timeStr);
    const found = intervals.find(interval => checkStart >= interval.start && checkStart < interval.end);
    return !!found;
  }, [occupiedIntervals]);

  const isIntervalAvailable = useCallback((
    date: string,
    barberName: string,
    startTime: string,
    durationMinutes: number,
    ignoreAppointmentId?: string
  ): boolean => isIntervalFree(occupiedIntervals.get(`${date}|${normalize(barberName)}`), startTime, durationMinutes, ignoreAppointmentId),
  [occupiedIntervals]);

  const findNextAvailableTime = useCallback((
    date: string,
    barberName: string,
    startTime: string,
    duration: number
  ): string | null => findNextFreeTime(occupiedIntervals.get(`${date}|${normalize(barberName)}`), startTime, duration, closingTime),
  [occupiedIntervals, closingTime]);

  const appointmentsByGridSlot = useMemo(() => {
    const map = new Map<string, Appointment>();
    for (const app of appointments) {
      if (!app || app.status === 'cancelado') continue;

      const start = timeToMinutes(app.time);
      const gridStart = Math.floor(start / 15) * 15;
      const gridTime = minutesToTime(gridStart);

      const key = `${app.date}|${normalize(app.barber)}|${gridTime}`;
      map.set(key, app);
    }
    return map;
  }, [appointments]);

  const getAppointmentHeightDesktop = useCallback((appointment: Appointment): number => {
    const duration = getServiceDuration(appointment);
    return (duration / 15) * SLOT_HEIGHT_DESKTOP - 8;
  }, [getServiceDuration]);

  const getAppointmentHeightMobile = useCallback((appointment: Appointment): number => {
    const duration = getServiceDuration(appointment);
    return (duration / 15) * SLOT_HEIGHT_MOBILE - 12;
  }, [getServiceDuration]);

  const getTopOffsetWithinSlot = useCallback((appointment: Appointment, slot: string, isMobileMode: boolean) => {
    const slotStart = timeToMinutes(slot);
    const appStart = timeToMinutes(appointment.time);
    const diff = Math.max(0, appStart - slotStart);
    const pxPerMinute = (isMobileMode ? SLOT_HEIGHT_MOBILE : SLOT_HEIGHT_DESKTOP) / 15;
    return diff * pxPerMinute;
  }, []);

  const isFullHour = (slot: string): boolean => slot.endsWith(':00');

  const handleDragStart = (e: React.DragEvent, id: string, status?: string) => {
    if (status === 'finalizado' || isMobile) return e.preventDefault();
    setDraggingAppId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = async (e: React.DragEvent, barberName: string, slotTime: string, targetDate: string) => {
    e.preventDefault();
    if (!draggingAppId || isMobile) return;

    const draggedApp = appointments.find(a => a.id === draggingAppId);
    if (!draggedApp) return;

    const duration = getServiceDuration(draggedApp);
    const originalMinutes = timeToMinutes(draggedApp.time) % 15;
    const slotStart = timeToMinutes(slotTime);
    const newTime = minutesToTime(slotStart + originalMinutes);

    const available = isIntervalAvailable(targetDate, barberName, newTime, duration, draggedApp.id);
    if (!available) {
      setDraggingAppId(null);
      return notify('⚠️ Este horário está ocupado ou há conflito de agenda.');
    }

    setLoading(true);
    try {
      await onUpdate(draggingAppId, { barber: barberName, time: newTime, date: targetDate });
    } catch (error) {
      console.error('❌ Erro ao mover agendamento:', error);
      notify('❌ Erro ao mover agendamento.');
    } finally {
      setLoading(false);
      setDraggingAppId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!await confirmDialog('⚠️ Deseja realmente excluir este agendamento?', { tone: 'error', confirmLabel: 'Sim, excluir', cancelLabel: 'Voltar' })) return;

    setLoading(true);
    try {
      await onDelete(id);
      setSelectedApp(null);
    } catch (error) {
      console.error('❌ Erro ao excluir:', error);
      notify('❌ Erro ao excluir agendamento.');
    } finally {
      setLoading(false);
    }
  };

  // O dono conferiu no banco que o Pix do cliente caiu
  const markPixPaid = async (app: Appointment) => {
    const at = new Date().toISOString();
    const result = (await onUpdate(app.id, { pix_paid_at: at })) as { success?: boolean } | undefined;
    if (result && result.success === false) return;
    setSelectedApp((cur) => (cur && cur.id === app.id ? { ...cur, pix_paid_at: at } : cur));
  };

  const handleFinalizeAppointment = () => {
    if (!selectedApp) return;
    onFinalize({ ...selectedApp });
    setSelectedApp(null);
  };

  const handleSlotClick = async (slot: string, date: string, barber: string, isOccupied: boolean) => {
    const barber_id = barbers.find(b => b.name === barber)?.id;
    if (isOccupied) {
      const nextTime = findNextAvailableTime(date, barber, slot, 30);
      if (nextTime) {
        if (await confirmDialog(`⚠️ ${slot} está ocupado.

✅ Próximo horário disponível: ${nextTime}

Deseja agendar para este horário?`, { confirmLabel: 'Agendar', cancelLabel: 'Voltar' })) {
          setBookingDraft({ date, barber, barber_id, time: nextTime, preValidated: true });
        }
      } else notify('❌ Não há mais horários disponíveis hoje para este barbeiro.');
      return;
    }
    setBookingDraft({ date, barber, barber_id, time: slot, preValidated: false });
  };

  if (!barbers || barbers.length === 0) return null;

  if (isMobile) {
    const targetDate = format(currentDate, 'yyyy-MM-dd');
    const activeBarber = viewMode === 'day' ? selectedBarberForDay : selectedBarberForWeek;

    const mobileStartsBySlot = new Map<string, Appointment>();
    for (const slot of timeSlots) {
      const key = `${targetDate}|${normalize(activeBarber)}|${slot}`;
      const app = appointmentsByGridSlot.get(key);
      if (app) mobileStartsBySlot.set(slot, app);
    }

    const { slotIndex: currentSlotIndex, minutesIntoSlot: currentMinutesIntoSlot } = getCurrentTimePosition();
    const currentTimeTopPosition = (currentSlotIndex * SLOT_HEIGHT_MOBILE) + (currentMinutesIntoSlot / 15) * SLOT_HEIGHT_MOBILE;

    return (
      <div className="relative space-y-4 pb-20 font-semibold">
        <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 border border-white/15 rounded-3xl p-4 space-y-4 sticky top-0 z-30 shadow-2xl backdrop-blur-xl">
          <div className="flex justify-between items-center">
            <button onClick={navigatePrev} className="p-3 hover:bg-white/10 rounded-full text-amber-400 transition-all active:scale-95">
              <ChevronLeft size={20} />
            </button>

            <div className="text-center flex-1">
              <h4 className="text-white font-semibold text-sm tracking-tight">
                {format(currentDate, "dd 'de' MMMM", { locale: ptBR })}
              </h4>
              <p className="text-xs text-slate-300/70 mt-1">
                {format(currentDate, 'EEEE', { locale: ptBR })}
              </p>
            </div>

            <button onClick={navigateNext} className="p-3 hover:bg-white/10 rounded-full text-amber-400 transition-all active:scale-95">
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="flex items-center gap-2 bg-white/7 rounded-2xl p-3 border border-white/15">
            <User size={16} className="text-amber-400" />
            <select
              className="flex-1 bg-transparent text-white text-xs font-semibold outline-none"
              value={activeBarber}
              onChange={(e) => {
                if (viewMode === 'day') setSelectedBarberForDay(e.target.value);
                else setSelectedBarberForWeek(e.target.value);
              }}
            >
              {barbers.map(b => (
                <option key={b.id || b.name} value={b.name} className="bg-zinc-950">
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setCurrentDate(new Date())}
            className="w-full px-3 py-2 bg-amber-500/15 text-amber-300 border border-amber-400/40 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-amber-500/20 transition-all active:scale-95"
          >
            <CalendarIcon size={12} />
            Ir para Hoje
          </button>
        </div>

        {loading && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[150] flex items-center justify-center">
            <div className="bg-zinc-900 border border-white/15 rounded-3xl p-8 flex flex-col items-center gap-4 shadow-2xl">
              <Loader2 className="animate-spin text-amber-400" size={40} />
              <p className="text-white text-sm font-semibold">Processando...</p>
            </div>
          </div>
        )}

        <div className="px-2" ref={scrollContainerRef}>
          <div className="relative rounded-3xl border border-white/15 bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 shadow-2xl overflow-hidden">
            <div className="absolute inset-0 pointer-events-none">
              {timeSlots.map((slot, i) => {
                const full = isFullHour(slot);
                return (
                  <div
                    key={slot}
                    style={{ top: i * SLOT_HEIGHT_MOBILE }}
                    className={`absolute left-0 right-0 ${full ? 'h-[2px] bg-white/15' : 'h-[1px] bg-white/8'}`}
                  />
                );
              })}
            </div>

            {isToday && (
              <div
                ref={currentTimeLineRef}
                className="absolute left-0 right-0 z-[70] pointer-events-none transition-all duration-1000 ease-linear"
                style={{ top: `${currentTimeTopPosition}px` }}
              >
                <div className="relative w-full flex items-center">
                  <div className="absolute -left-1 w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                  <div className="w-full h-[2px] bg-red-500 opacity-90" />
                </div>
              </div>
            )}

            <div className="relative">
              {timeSlots.map((slot) => {
                const isFullHourSlot = isFullHour(slot);
                const startApp = mobileStartsBySlot.get(slot);
                const slotOccupied = isTimeOccupied(targetDate, activeBarber, slot);
                const isStart = Boolean(startApp);

                return (
                  <div key={slot} className="relative" style={{ height: SLOT_HEIGHT_MOBILE }}>
                    <div className="absolute left-0 top-0 bottom-0 w-[82px] flex items-center justify-center border-r border-white/15 bg-black/10">
                      <span className={`font-mono text-[12px] font-bold ${isFullHourSlot ? 'text-amber-300' : 'text-slate-200'}`}>
                        {slot}
                      </span>
                    </div>

                    {!slotOccupied && (
                      <button
                        onClick={() => handleSlotClick(slot, targetDate, activeBarber, false)}
                        className="absolute left-[82px] right-0 top-0 bottom-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-all"
                        title="Novo agendamento"
                      >
                        <div className="flex items-center gap-2 text-amber-300/80">
                          <Plus size={16} />
                          <span className="text-xs font-semibold">Disponível</span>
                        </div>
                      </button>
                    )}

                    {slotOccupied && !isStart && (
                      <button
                        onClick={() => handleSlotClick(slot, targetDate, activeBarber, true)}
                        className="absolute left-[82px] right-0 top-0 bottom-0 flex items-center justify-end pr-4 opacity-70 hover:opacity-100 transition-all"
                        title="Ver próximo horário livre"
                      >
                        <XCircle size={16} className="text-red-400/80" />
                      </button>
                    )}

                    {startApp && (
                      <button
                        onClick={() => setSelectedApp(startApp)}
                        className={`absolute left-[90px] right-2 z-30 rounded-2xl p-4 border-2 text-left overflow-hidden shadow-2xl transition-all active:scale-[0.99]
                          ${startApp.status === 'finalizado'
                            ? 'bg-emerald-500/15 border-emerald-400/45 shadow-emerald-500/20'
                            : isPaidWithPlan(startApp) || (startApp.payment_method?.toLowerCase() === 'plano')
                              ? 'bg-purple-500/20 border-purple-400/50 shadow-purple-500/30' // ✅ COR ROXA PARA ASSINANTES
                              : startApp.created_by_admin
                                ? 'bg-amber-500/15 border-amber-400/45 shadow-amber-500/20'
                                : 'bg-cyan-400/15 border-cyan-300/45 shadow-cyan-500/20'
                          }`}
                        style={{
                          top: 6 + getTopOffsetWithinSlot(startApp, slot, true),
                          height: `${getAppointmentHeightMobile(startApp)}px`
                        }}
                      >
                        <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-70" />

                        <div className="relative z-10 flex justify-between items-start mb-2">
                          <div className="space-y-1">
                            <span className="font-mono text-xs font-bold text-white bg-black/25 px-2 py-1 rounded backdrop-blur-sm">
                              {startApp.time}
                            </span>
                            <span className="block text-xs text-slate-200/70 ml-1">
                              até {minutesToTime(timeToMinutes(startApp.time) + getServiceDuration(startApp))}
                            </span>
                          </div>

                          {/* ✅ NOVO: Ícone de coroa para assinantes */}
                          {(isPaidWithPlan(startApp) || isSubscriber(startApp.customerPhone)) && (
                            <div className="bg-purple-500/30 p-1.5 rounded-full backdrop-blur-sm">
                              <Crown size={14} className="text-purple-300" />
                            </div>
                          )}

                          {!!startApp.pix_due && startApp.status !== 'finalizado' && (
                            <div
                              className={`p-1.5 rounded-full backdrop-blur-sm ${startApp.pix_paid_at ? 'bg-emerald-500/25' : 'bg-amber-500/30'}`}
                              title={startApp.pix_paid_at ? 'Pix recebido' : 'Pix a confirmar'}
                            >
                              <QrCode size={14} className={startApp.pix_paid_at ? 'text-emerald-300' : 'text-amber-200'} />
                            </div>
                          )}

                          {startApp.status === 'finalizado' && (
                            <div className="bg-emerald-500/25 p-1.5 rounded-full backdrop-blur-sm">
                              <ShieldCheck size={14} className="text-emerald-300" />
                            </div>
                          )}
                        </div>

                        <p className="relative z-10 text-white font-semibold text-sm mb-1">
                          {startApp.customerName}
                        </p>
                        <p className="relative z-10 text-slate-100/75 text-xs font-bold">
                          {startApp.service}
                        </p>

                        <div className="relative z-10 flex items-center gap-1 mt-2 text-xs text-slate-100/60">
                          <Clock size={10} />
                          {getServiceDuration(startApp)} min
                          {/* ✅ NOVO: Badge de plano */}
                          {isPaidWithPlan(startApp) && (
                            <span className="ml-2 bg-purple-500/30 text-purple-300 px-1.5 py-0.5 rounded text-xs font-semibold">
                              PLANO
                            </span>
                          )}
                        </div>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {isToday && (
          <button
            onClick={scrollToCurrentTime}
            className="fixed bottom-24 right-4 z-40 p-4 bg-gradient-to-br from-red-500 to-red-600 text-white rounded-full shadow-2xl shadow-red-500/40 hover:shadow-red-500/60 active:scale-95 transition-all border-2 border-white/20 backdrop-blur-sm"
            title="Ir para horário atual"
          >
            <Navigation size={20} className="animate-pulse" />
          </button>
        )}

        {selectedApp && (
          <AppointmentDetailsModal
            appointment={selectedApp}
            compact={true}
            paidWithPlan={isPaidWithPlan(selectedApp)}
            durationMinutes={getServiceDuration(selectedApp)}
            onFinalize={handleFinalizeAppointment}
            onMarkPixPaid={() => markPixPaid(selectedApp)}
            onDelete={() => handleDelete(selectedApp.id)}
            onClose={() => setSelectedApp(null)}
          />
        )}

        {bookingDraft && (
          <NewAppointmentModal
            compact={true}
            draft={bookingDraft}
            barbershopId={barbershopId}
            services={services}
            isAvailable={isIntervalAvailable}
            findNextFree={findNextAvailableTime}
            onSave={onSave}
            onClose={() => setBookingDraft(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-center bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 border border-white/15 rounded-2xl p-4 gap-4 shadow-2xl">
        <div className="flex bg-white/7 p-1 rounded-xl border border-white/15">
          <button
            onClick={() => setViewMode('day')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase transition-all ${viewMode === 'day'
              ? 'bg-gradient-to-r from-amber-300 to-amber-400 text-black shadow-lg shadow-amber-500/20'
              : 'text-slate-200/70 hover:text-white hover:bg-white/5'
              }`}
          >
            Dia
          </button>
          <button
            onClick={() => setViewMode('week')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase transition-all ${viewMode === 'week'
              ? 'bg-gradient-to-r from-amber-300 to-amber-400 text-black shadow-lg shadow-amber-500/20'
              : 'text-slate-200/70 hover:text-white hover:bg-white/5'
              }`}
          >
            Semana
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button onClick={navigatePrev} className="p-2 hover:bg-white/10 rounded-full text-amber-300 transition-all">
            <ChevronLeft />
          </button>

          <div className="text-center">
            <h4 className="text-white font-semibold tracking-tight">
              {viewMode === 'day'
                ? format(currentDate, "dd 'de' MMMM", { locale: ptBR })
                : `Semana de ${format(weekStart, 'dd/MM')}`}
            </h4>

            {viewMode === 'week' && (
              <div className="mt-2 relative group">
                <select
                  className="appearance-none w-full bg-white/10 border border-white/15 rounded-xl px-4 py-2 pr-8 text-xs text-white font-semibold outline-none hover:bg-white/15 transition-all backdrop-blur-sm cursor-pointer"
                  value={selectedBarberForWeek}
                  onChange={(e) => setSelectedBarberForWeek(e.target.value)}
                >
                  {barbers.map(b => (
                    <option key={b.id || b.name} value={b.name} className="bg-zinc-950 text-white">
                      {b.name}
                    </option>
                  ))}
                </select>

                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-amber-400 group-hover:text-white transition-colors">
                  <ChevronDown size={14} />
                </div>
              </div>
            )}
          </div>

          <button onClick={navigateNext} className="p-2 hover:bg-white/10 rounded-full text-amber-300 transition-all">
            <ChevronRight />
          </button>
        </div>

        <button
          onClick={() => setCurrentDate(new Date())}
          className="px-4 py-2 bg-amber-500/15 text-amber-200 border border-amber-400/40 rounded-xl text-xs font-semibold hover:bg-amber-500/20 transition-all"
        >
          Hoje
        </button>
      </div>

      <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 border border-white/15 rounded-3xl p-6 shadow-2xl overflow-x-auto custom-scrollbar relative" ref={scrollContainerRef}>
        {loading && (
          <div className="absolute inset-0 bg-black/20 backdrop-blur-[2px] z-[150] flex items-center justify-center rounded-3xl">
            <div className="bg-zinc-900 border border-white/15 rounded-3xl p-8 flex flex-col items-center gap-4 shadow-2xl">
              <Loader2 className="animate-spin text-amber-300" size={40} />
              <p className="text-white text-sm font-semibold">Processando...</p>
            </div>
          </div>
        )}

        <div className="min-w-[1000px]">
          <div className="grid grid-cols-[110px_repeat(auto-fit,minmax(160px,1fr))] gap-4 mb-8 sticky top-0 bg-gradient-to-br from-zinc-900 to-zinc-900 pb-4 border-b border-white/12 z-20 backdrop-blur-xl">
            <div className="flex items-center justify-center text-slate-100 font-semibold text-[12px]">
              Horário
            </div>

            {(viewMode === 'day' ? barbers : weekDays).map((item, idx) => (
              <div key={idx} className="text-center p-4 bg-white/7 rounded-2xl border border-white/15 shadow-lg">
                <p className="text-amber-300 font-semibold text-xs">
                  {viewMode === 'day'
                    ? (item as Barber).name
                    : format(item as Date, 'eee dd/MM', { locale: ptBR })}
                </p>

                {viewMode === 'week' && (
                  <p className="text-xs text-slate-200/70 font-semibold mt-1">
                    {selectedBarberForWeek}
                  </p>
                )}
              </div>
            ))}
          </div>

          {timeSlots.map((slot, slotIndex) => {
            const isFullHourSlot = isFullHour(slot);
            const { slotIndex: currentSlotIndex, minutesIntoSlot: currentMinutesIntoSlot } = getCurrentTimePosition();
            const isCurrentSlot = isToday && slotIndex === currentSlotIndex;

            return (
              <div key={slot} className="relative">
                <div
                  className={`absolute left-0 right-0 ${isFullHourSlot ? 'h-[2px] bg-white/15' : 'h-[1px] bg-white/8'
                    } ${slotIndex === 0 ? 'top-0' : '-top-1'}`}
                />

                {isCurrentSlot && (
                  <div
                    ref={currentTimeLineRef}
                    className="absolute left-0 right-0 z-[70] pointer-events-none transition-all duration-1000 ease-linear"
                    style={{
                      top: `${(currentMinutesIntoSlot / 15) * 100}%`,
                    }}
                  >
                    <div className="relative w-full">
                      <div className="absolute -left-1 -top-[5px] w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                      <div className="w-full h-[2px] bg-red-500" />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-[110px_repeat(auto-fit,minmax(160px,1fr))] gap-4 mb-2 min-h-[64px]">
                  <div className={`flex items-center justify-center font-mono text-[15px] font-bold border-r border-white/15 ${isFullHourSlot ? 'text-amber-300' : 'text-slate-100'
                    }`}>
                    {slot}
                  </div>

                  {(viewMode === 'day' ? barbers : weekDays).map((colItem, idx) => {
                    const targetDate =
                      viewMode === 'day'
                        ? format(currentDate, 'yyyy-MM-dd')
                        : format(colItem as Date, 'yyyy-MM-dd');

                    const barberName = viewMode === 'day' ? (colItem as Barber).name : selectedBarberForWeek;

                    const key = `${targetDate}|${normalize(barberName)}|${slot}`;
                    const appStartingHere = appointmentsByGridSlot.get(key);

                    const isByAdmin = appStartingHere?.created_by_admin === true;
                    const isFinalized = appStartingHere?.status === 'finalizado';
                    // ✅ NOVO: Verifica se é assinante ou pagou com plano
                    const isPlanUser = appStartingHere ?
                      (isPaidWithPlan(appStartingHere) || isSubscriber(appStartingHere.customerPhone)) : false;

                    const slotOccupied = isTimeOccupied(targetDate, barberName, slot);

                    return (
                      <div
                        key={idx}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          if (slotOccupied) return;
                          handleDrop(e, barberName, slot, targetDate);
                        }}
                        className="relative rounded-2xl min-h-[64px] bg-white/[0.03] border border-white/10"
                      >
                        {slotOccupied && !appStartingHere && (
                          <div className="absolute inset-0 rounded-2xl bg-red-500/6 border border-red-400/15" />
                        )}

                        {appStartingHere ? (
                          <div
                            draggable={!isFinalized}
                            onDragStart={(e) => handleDragStart(e, appStartingHere.id, appStartingHere.status)}
                            onClick={() => setSelectedApp(appStartingHere)}
                            style={{
                              height: `${getAppointmentHeightDesktop(appStartingHere)}px`,
                              top: 6 + getTopOffsetWithinSlot(appStartingHere, slot, false),
                              zIndex: 50
                            }}
                            className={`absolute left-0 right-0 mx-1 text-black rounded-xl p-2 shadow-xl flex flex-col transition-all group overflow-hidden border
                              ${isFinalized
                                ? 'bg-emerald-500/90 border-emerald-200/40 cursor-default'
                                : isPlanUser // ✅ COR ROXA PARA ASSINANTES
                                  ? 'bg-purple-500/90 border-purple-200/50 cursor-move hover:brightness-110'
                                  : isByAdmin
                                    ? 'bg-amber-400 border-amber-200/50 cursor-move hover:brightness-110'
                                    : 'bg-cyan-300 border-cyan-100/50 cursor-move hover:brightness-110'
                              }`}
                          >
                            <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                            <div className="flex justify-between items-center leading-none mb-1 relative z-10">
                              <span className="bg-black/20 px-1 rounded text-xs font-bold backdrop-blur-sm">
                                {appStartingHere.time}
                              </span>
                              <div className="flex gap-1">
                                {isPlanUser && (
                                  <Crown size={10} className="text-white/80" />
                                )}
                                {!!appStartingHere.pix_due && !isFinalized && (
                                  <QrCode size={10} className={appStartingHere.pix_paid_at ? 'text-emerald-200' : 'text-amber-100'} aria-label={appStartingHere.pix_paid_at ? 'Pix recebido' : 'Pix a confirmar'} />
                                )}
                                {isFinalized && (
                                  <ShieldCheck size={10} className="text-black/60" />
                                )}
                              </div>
                            </div>

                            <p className="font-semibold text-xs truncate relative z-10">
                              {appStartingHere.customerName}
                            </p>
                            <p className="text-xs font-bold opacity-70 truncate relative z-10">
                              {appStartingHere.service}
                            </p>
                            <div className="relative z-10 flex items-center justify-between mt-auto">
                              <p className="text-xs font-bold opacity-60">
                                {getServiceDuration(appStartingHere)}min
                              </p>
                              {isPlanUser && (
                                <span className="text-xs font-semibold bg-white/20 px-1 rounded">
                                  PLANO
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleSlotClick(slot, targetDate, barberName, slotOccupied)}
                            className={`absolute inset-0 flex items-center justify-center group transition-all rounded-2xl ${slotOccupied
                              ? 'opacity-100 bg-red-500/6 hover:bg-red-500/10'
                              : 'opacity-0 hover:opacity-100 hover:bg-amber-300/10'
                              }`}
                            title={slotOccupied ? 'Ver próximo horário livre' : 'Novo agendamento'}
                          >
                            {slotOccupied ? (
                              <XCircle size={14} className="text-red-400/80 group-hover:text-red-300" />
                            ) : (
                              <Plus size={14} className="text-amber-200 group-hover:text-amber-100 group-hover:rotate-90 transition-transform" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isToday && (
        <button
          onClick={scrollToCurrentTime}
          className="fixed bottom-8 right-8 z-40 p-5 bg-gradient-to-br from-red-500 to-red-600 text-white rounded-full shadow-2xl shadow-red-500/50 hover:shadow-red-500/70 hover:scale-110 active:scale-95 transition-all border-2 border-white/20 backdrop-blur-sm"
          title="Ir para horário atual"
        >
          <Navigation size={20} className="animate-pulse" />
        </button>
      )}

      {selectedApp && (
        <AppointmentDetailsModal
          appointment={selectedApp}
          compact={false}
          paidWithPlan={isPaidWithPlan(selectedApp)}
          durationMinutes={getServiceDuration(selectedApp)}
          onFinalize={handleFinalizeAppointment}
          onMarkPixPaid={() => markPixPaid(selectedApp)}
          onDelete={() => handleDelete(selectedApp.id)}
          onClose={() => setSelectedApp(null)}
        />
      )}

      {bookingDraft && (
        <NewAppointmentModal
          compact={false}
          draft={bookingDraft}
          barbershopId={barbershopId}
          services={services}
          isAvailable={isIntervalAvailable}
          findNextFree={findNextAvailableTime}
          onSave={onSave}
          onClose={() => setBookingDraft(null)}
        />
      )}
    </div>
  );
};

export default AdminCalendarView;