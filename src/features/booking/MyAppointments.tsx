import React, { useEffect, useState, useMemo } from 'react';
import { useBooking, type Appointment } from './BookingContext';
import { supabase } from '@/lib/supabase';
import { brasiliaNow, canClientCancel } from '@/lib/schedule';
import { APPOINTMENT_WHATSAPP_ENABLED } from '@/lib/features';
import { Clock, ChevronLeft, User, Loader2, Trash2, Search, X, XCircle, CalendarDays, SlidersHorizontal } from 'lucide-react';
import { Badge, Button, EmptyState, inputClass } from '@/components/ui';
import { notify, confirmDialog } from '@/lib/dialog';
import PixPayment, { type ShopPix } from './PixPayment';


interface MyAppointmentsProps {
  onBack: () => void;
  customerPhone: string;
  userId: string;
  isAdmin: boolean;
  barbershopId?: string | null;
}

type FilterStatus = 'todos' | 'pendente' | 'confirmado' | 'finalizado' | 'cancelado';
type SortType = 'data-asc' | 'data-desc' | 'status';
type DateFilterType = 'todos' | 'hoje' | 'semana' | 'mes' | 'proximos' | 'passados' | 'personalizado';

const MyAppointments: React.FC<MyAppointmentsProps> = ({
  onBack,
  customerPhone,
  userId,
  isAdmin,
  barbershopId
}) => {
  const { appointments, loading, updateStatus, deleteAppointment, sendCancellationNotification, fetchAppointments } = useBooking();
  const [justUpdated, setJustUpdated] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number>(Date.now());

  const [filterStatus, setFilterStatus] = useState<FilterStatus>('todos');
  const [sortType, setSortType] = useState<SortType>('data-asc');
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilterType>('proximos');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  useEffect(() => {
    setLastUpdate(Date.now());
  }, [appointments]);

  // Antecedência mínima para o cliente cancelar (configurada pela barbearia; 0 = a qualquer momento)
  const [minCancelHours, setMinCancelHours] = useState(0);
  useEffect(() => {
    if (!barbershopId || isAdmin) return;
    supabase
      .from('barbershop_settings')
      .select('min_cancel_hours')
      .eq('barbershop_id', barbershopId)
      .maybeSingle()
      .then(({ data }) => setMinCancelHours(Number((data as { min_cancel_hours?: number } | null)?.min_cancel_hours ?? 0)));
  }, [barbershopId, isAdmin]);

  // Chave Pix da barbearia, para o cliente pagar ou avisar o Pix de um agendamento já feito
  const [shopPix, setShopPix] = useState<ShopPix | null>(null);
  const [openPixId, setOpenPixId] = useState<string | null>(null);
  useEffect(() => {
    if (!barbershopId || isAdmin) return;
    supabase
      .from('barbershops')
      .select('pix_key, pix_name, pix_city')
      .eq('id', barbershopId)
      .maybeSingle()
      .then(({ data }) => {
        setShopPix(data?.pix_key && data.pix_name && data.pix_city
          ? { pix_key: data.pix_key, pix_name: data.pix_name, pix_city: data.pix_city }
          : null);
      });
  }, [barbershopId, isAdmin]);

  // O vínculo cliente→barbearia pode ser gravado logo após o login; garante dados frescos ao abrir a tela.
  useEffect(() => {
    if (barbershopId) fetchAppointments(barbershopId);
  }, [barbershopId, fetchAppointments]);

  const isDateInRange = (appointmentDate: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const appDate = new Date(appointmentDate + 'T00:00:00');

    switch (dateFilter) {
      case 'hoje':
        return appDate.toDateString() === today.toDateString();

      case 'semana': {
        const weekEnd = new Date(today);
        weekEnd.setDate(today.getDate() + 7);
        return appDate >= today && appDate <= weekEnd;
      }

      case 'mes': {
        const monthEnd = new Date(today);
        monthEnd.setMonth(today.getMonth() + 1);
        return appDate >= today && appDate <= monthEnd;
      }

      case 'proximos':
        return appDate >= today;

      case 'passados':
        return appDate < today;

      case 'personalizado': {
        if (!customStartDate && !customEndDate) return true;

        const start = customStartDate ? new Date(customStartDate + 'T00:00:00') : new Date('1900-01-01');
        const end = customEndDate ? new Date(customEndDate + 'T23:59:59') : new Date('2100-12-31');

        return appDate >= start && appDate <= end;
      }

      default:
        return true;
    }
  };

  const filtered = useMemo(() => { 
    return appointments.filter(app => {
      if (isAdmin) return true;

      if (app.status === 'cancelado') return false;

      const matchUserId = userId && app.user_id === userId;
      const cleanAppPhone = (app.customerPhone || "").toString().replace(/\D/g, "");
      const cleanUserPhone = (customerPhone || "").toString().replace(/\D/g, "");
      const matchPhone = cleanUserPhone && cleanAppPhone && cleanAppPhone.slice(-9) === cleanUserPhone.slice(-9);

      return matchUserId || matchPhone;
    });
  }, [appointments, isAdmin, userId, customerPhone, lastUpdate]);

  const myAppointments = useMemo(() => {
    let result = Array.from(new Map<string, Appointment>(filtered.map(item => [item.id, item])).values());

    if (filterStatus !== 'todos') {
      result = result.filter(app => app.status === filterStatus);
    }

    result = result.filter(app => isDateInRange(app.date));

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(app =>
        app.service.toLowerCase().includes(term) ||
        app.barber.toLowerCase().includes(term) ||
        app.customerName?.toLowerCase().includes(term)
      );
    }

    result.sort((a, b) => {
      switch (sortType) {
        case 'data-desc':
          return b.date.localeCompare(a.date) || b.time.localeCompare(a.time);
        case 'status':
          return a.status.localeCompare(b.status);
        default:
          // histórico: mais recente primeiro
          if (dateFilter === 'passados') return b.date.localeCompare(a.date) || b.time.localeCompare(a.time);
          return a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
      }
    });

    return result;
  }, [filtered, filterStatus, sortType, searchTerm, dateFilter, customStartDate, customEndDate, lastUpdate]);

  const stats = useMemo(() => ({
    total: filtered.length,
    pendente: filtered.filter(a => a.status === 'pendente').length,
    confirmado: filtered.filter(a => a.status === 'confirmado').length,
    finalizado: filtered.filter(a => a.status === 'finalizado').length,
    cancelado: filtered.filter(a => a.status === 'cancelado').length,
  }), [filtered, lastUpdate]);

  useEffect(() => {
    const previousData = JSON.parse(sessionStorage.getItem('my-appointments-data') || '{}');
    const previousIds = new Set(previousData.ids || []);
    const previousStatusMap = new Map(Object.entries(previousData.statusMap || {}));

    const currentIds = myAppointments.map(a => a.id);
    const currentStatusMap = new Map(myAppointments.map(a => [a.id, a.status]));

    const newAppointment = myAppointments.find(app => !previousIds.has(app.id));

    const changedAppointment = myAppointments.find(app =>
      previousIds.has(app.id) &&
      previousStatusMap.get(app.id) !== app.status &&
      app.status === 'confirmado'
    );

    if (newAppointment || changedAppointment) {
      const targetId = newAppointment?.id || changedAppointment?.id;
      setJustUpdated(targetId!);
      setTimeout(() => setJustUpdated(null), 3000);
    }

    sessionStorage.setItem('my-appointments-data', JSON.stringify({
      ids: currentIds,
      statusMap: Object.fromEntries(currentStatusMap)
    }));
  }, [myAppointments]);

  const handleCancel = async (id: string) => {
    const appointment = myAppointments.find(a => a.id === id);

    if (!isAdmin && appointment?.status === 'confirmado') {
      notify("⚠️ Agendamentos confirmados não podem ser cancelados pelo app. Entre em contato com a barbearia.");
      return;
    }

    if (!isAdmin && appointment && appointment.status !== 'cancelado'
        && !canClientCancel(appointment.date, appointment.time, minCancelHours, brasiliaNow())) {
      notify(`⚠️ Esta barbearia aceita cancelamento pelo app só até ${minCancelHours} h antes do horário. Entre em contato com a barbearia.`);
      return;
    }

    const isCanceled = appointment?.status === 'cancelado';
    const confirmMessage = isCanceled
      ? "🗑️ Deseja realmente EXCLUIR permanentemente este agendamento cancelado?"
      : "⚠️ Deseja realmente CANCELAR este agendamento?";

    if (await confirmDialog(confirmMessage, isCanceled
      ? { tone: 'error', confirmLabel: 'Sim, excluir', cancelLabel: 'Voltar' }
      : { tone: 'warning', confirmLabel: 'Sim, cancelar', cancelLabel: 'Voltar' })) {
      try {
        let result;

        if (isAdmin && isCanceled) {
          result = await deleteAppointment(id);
        } else {
          result = await updateStatus(id, { status: 'cancelado' });

          if (APPOINTMENT_WHATSAPP_ENABLED && result.success && appointment) {
            sendCancellationNotification(appointment)
              .then(notifResult => {
                if (!notifResult.success) {
                  console.warn('⚠️ Notificação não enviada (em background):', notifResult.error);
                }
              })
              .catch(err => {
                console.warn('⚠️ Erro em background na notificação:', err);
              });
          }
        }

        if (result.success) {
          notify(isCanceled
            ? "✅ Agendamento excluído com sucesso!"
            : "✅ Agendamento cancelado com sucesso!"
          );
          
          if (barbershopId) {
            await fetchAppointments(barbershopId);
          }
        } else if (result.error && /Cancelamento pelo app/i.test(result.error)) {
          // regra da barbearia (validada no banco): não é erro do app
          notify('⚠️ ' + result.error);
        } else {
          throw new Error(result.error);
        }
      } catch (err) {
        console.error('ERRO ao cancelar:', err);
        notify("❌ Erro ao processar o agendamento.");
      }
    }
  };

  const clearFilters = () => {
    setFilterStatus('todos');
    setSortType('data-asc');
    setSearchTerm('');
    setDateFilter('proximos');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  const hasActiveFilters = filterStatus !== 'todos' ||
    sortType !== 'data-asc' ||
    searchTerm !== '' ||
    !['proximos', 'passados', 'todos'].includes(dateFilter) ||
    customStartDate !== '' ||
    customEndDate !== '';

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="animate-spin text-amber-500" size={32} />
        <p className="text-sm text-zinc-400">Carregando agendamentos…</p>
      </div>
    );
  }

  const STATUS_META: Record<string, { label: string; tone: 'amber' | 'green' | 'blue' | 'red' | 'neutral' }> = {
    pendente: { label: 'Pendente', tone: 'amber' },
    confirmado: { label: 'Confirmado', tone: 'green' },
    finalizado: { label: 'Concluído', tone: 'blue' },
    cancelado: { label: 'Cancelado', tone: 'red' },
  };

  const statusChips: { key: FilterStatus; label: string; count: number }[] = [
    { key: 'todos', label: 'Todos', count: stats.total },
    { key: 'pendente', label: 'Pendentes', count: stats.pendente },
    { key: 'confirmado', label: 'Confirmados', count: stats.confirmado },
    { key: 'finalizado', label: 'Concluídos', count: stats.finalizado },
    ...((isAdmin || stats.cancelado > 0) ? [{ key: 'cancelado' as FilterStatus, label: 'Cancelados', count: stats.cancelado }] : []),
  ];

  const tabs: { key: DateFilterType; label: string }[] = [
    { key: 'proximos', label: 'Próximos' },
    { key: 'passados', label: 'Histórico' },
    { key: 'todos', label: 'Todos' },
  ];

  const chipClass = (active: boolean) =>
    `flex-shrink-0 h-9 px-3.5 rounded-full border text-sm font-medium transition-colors ${active
      ? 'bg-white text-zinc-950 border-white'
      : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'}`;

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 md:pt-10 pb-24">
      {/* Cabeçalho */}
      <div className="flex items-start gap-3 mb-6">
        <button
          onClick={onBack}
          aria-label="Voltar"
          className="mt-0.5 p-2 -ml-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {isAdmin ? 'Agenda geral' : 'Meus agendamentos'}
          </h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            {myAppointments.length === 1 ? '1 agendamento' : `${myAppointments.length} agendamentos`}
            {hasActiveFilters && ` (de ${stats.total})`}
          </p>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          aria-expanded={showFilters}
          className={`relative inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border text-sm font-medium transition-colors ${showFilters
            ? 'bg-zinc-800 border-zinc-700 text-white'
            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'}`}
        >
          <SlidersHorizontal size={16} />
          <span className="hidden sm:inline">Filtros</span>
          {hasActiveFilters && <span className="h-2 w-2 rounded-full bg-amber-500" aria-label="filtros ativos" />}
        </button>
      </div>

      {/* Abas de período */}
      <div role="tablist" aria-label="Período" className="grid grid-cols-3 p-1 mb-4 rounded-xl bg-zinc-900 border border-zinc-800">
        {tabs.map(tab => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={dateFilter === tab.key}
            onClick={() => { setDateFilter(tab.key); setCustomStartDate(''); setCustomEndDate(''); }}
            className={`h-9 rounded-lg text-sm font-medium transition-colors ${dateFilter === tab.key ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Painel de filtros */}
      {showFilters && (
        <div className="mb-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-4 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
            <input
              type="text"
              placeholder={isAdmin ? 'Buscar serviço, profissional ou cliente' : 'Buscar serviço ou profissional'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputClass} pl-10 pr-10`}
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} aria-label="Limpar busca" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white">
                <X size={16} />
              </button>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">Status</p>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4">
              {statusChips.map(chip => (
                <button key={chip.key} onClick={() => setFilterStatus(chip.key)} className={chipClass(filterStatus === chip.key)}>
                  {chip.label} <span className="ml-1 tabular-nums opacity-60">{chip.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">Período</p>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4">
              {([
                { key: 'hoje', label: 'Hoje' },
                { key: 'semana', label: 'Próximos 7 dias' },
                { key: 'mes', label: 'Próximos 30 dias' },
                { key: 'personalizado', label: 'Personalizado' },
              ] as { key: DateFilterType; label: string }[]).map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => { setDateFilter(key); if (key !== 'personalizado') { setCustomStartDate(''); setCustomEndDate(''); } }}
                  className={chipClass(dateFilter === key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {dateFilter === 'personalizado' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1.5">
                  <span className="block text-xs text-zinc-400">De</span>
                  <input type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} className={inputClass} />
                </label>
                <label className="space-y-1.5">
                  <span className="block text-xs text-zinc-400">Até</span>
                  <input type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} className={inputClass} />
                </label>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">Ordenar</p>
            <div className="flex gap-2">
              {([
                { key: 'data-asc', label: 'Data (mais cedo)' },
                { key: 'data-desc', label: 'Data (mais tarde)' },
                { key: 'status', label: 'Status' },
              ] as { key: SortType; label: string }[]).map(({ key, label }) => (
                <button key={key} onClick={() => setSortType(key)} className={chipClass(sortType === key)}>{label}</button>
              ))}
            </div>
          </div>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>Limpar filtros</Button>
          )}
        </div>
      )}

      {/* Lista */}
      {myAppointments.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={32} />}
          title={hasActiveFilters ? 'Nenhum resultado' : dateFilter === 'passados' ? 'Nenhum atendimento anterior' : 'Nenhum agendamento'}
          description={hasActiveFilters
            ? 'Ajuste ou limpe os filtros para ver outros agendamentos.'
            : dateFilter === 'proximos' && !isAdmin
              ? 'Quando você agendar um horário, ele aparece aqui.'
              : undefined}
          action={hasActiveFilters ? <Button variant="secondary" size="sm" onClick={clearFilters}>Limpar filtros</Button> : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {myAppointments.map(app => {
            const meta = STATUS_META[app.status] ?? { label: app.status, tone: 'neutral' as const };
            const d = new Date(app.date + 'T12:00:00');
            const isCanceled = app.status === 'cancelado';
            const canAct = isAdmin || !['confirmado', 'finalizado'].includes(app.status);
            return (
              <li
                key={app.id}
                className={`flex gap-4 rounded-2xl border p-4 transition-colors ${justUpdated === app.id
                  ? 'border-emerald-500/60 bg-emerald-500/5'
                  : 'border-zinc-800 bg-zinc-900/60'}`}
              >
                {/* Data */}
                <div className={`w-14 flex-shrink-0 rounded-xl border flex flex-col items-center justify-center py-2 ${isCanceled ? 'border-zinc-800 text-zinc-600' : 'border-zinc-700 text-white'}`}>
                  <span className="text-xs capitalize text-zinc-500">{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
                  <span className="text-xl font-semibold leading-none tabular-nums">{d.getDate()}</span>
                  <span className="text-xs capitalize text-zinc-500">{d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
                </div>

                {/* Detalhes */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`font-medium truncate ${isCanceled ? 'text-zinc-500 line-through' : 'text-white'}`}>{app.service}</p>
                    <Badge tone={meta.tone} className="flex-shrink-0">{meta.label}</Badge>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-400">
                    <span className="inline-flex items-center gap-1.5"><Clock size={14} /> {app.time}</span>
                    <span className="inline-flex items-center gap-1.5"><User size={14} /> {app.barber}</span>
                  </p>
                  {isAdmin && app.customerName && (
                    <p className="mt-1 text-sm text-zinc-500 truncate">Cliente: {app.customerName}</p>
                  )}

                  {!isAdmin && shopPix && !!app.pix_due && ['pendente', 'confirmado'].includes(app.status) && (
                    app.pix_paid_at ? (
                      <p className="mt-2 text-sm text-emerald-300">Pix de {app.pix_due.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} confirmado pela barbearia.</p>
                    ) : (
                      <div className="mt-3">
                        <button
                          onClick={() => setOpenPixId(openPixId === app.id ? null : app.id)}
                          aria-expanded={openPixId === app.id}
                          className="text-sm font-semibold text-amber-400 hover:text-amber-300"
                        >
                          {openPixId === app.id
                            ? 'Fechar Pix'
                            : app.pix_reported_at
                              ? 'Pix avisado · ver código'
                              : app.pix_required ? 'Pagar o sinal pelo Pix' : 'Pagar adiantado pelo Pix'}
                        </button>
                        {openPixId === app.id && (
                          <div className="mt-3">
                            <PixPayment
                              shop={shopPix}
                              appointmentId={app.id}
                              amount={app.pix_due}
                              required={!!app.pix_required}
                              reportedAt={app.pix_reported_at ?? null}
                              paidAt={app.pix_paid_at ?? null}
                              onReported={() => { if (barbershopId) void fetchAppointments(barbershopId); }}
                            />
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {canAct && (
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() => handleCancel(app.id)}
                        title={isCanceled ? 'Excluir Agendamento (Permanente)' : 'Cancelar Agendamento'}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        {isCanceled ? <><Trash2 size={14} /> Excluir</> : <><XCircle size={14} /> Cancelar</>}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default MyAppointments;
