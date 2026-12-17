// Modal de novo agendamento/encaixe feito pelo dono na agenda.
// Abre num horário da grade (draft) e cuida do próprio formulário.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Clock, Loader2, Phone, Search, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { DEFAULT_DURATION, minutesToTime, parseDurationMinutes, timeToMinutes } from '@/lib/schedule';
import type { AvailabilityCheck, BookingDraft, Customer, NextFreeFinder, Service } from './types';
import { notify } from '@/lib/dialog';

interface NewAppointmentModalProps {
  compact: boolean;
  draft: BookingDraft;
  barbershopId: string;
  services: Service[];
  isAvailable: AvailabilityCheck;
  findNextFree: NextFreeFinder;
  /** addAppointment do BookingContext: { success, error } */
  onSave: (appointment: any) => Promise<any>;
  onClose: () => void;
}

const NewAppointmentModal: React.FC<NewAppointmentModalProps> = ({
  compact,
  draft,
  barbershopId,
  services,
  isAvailable,
  findNextFree,
  onSave,
  onClose,
}) => {
  const [newBooking, setNewBooking] = useState({
    customerName: '',
    customerPhone: '',
    barber_id: draft.barber_id ?? '',
    barber: draft.barber,
    time: draft.time,
    service: '',
    price: 0,
    date: draft.date,
    duration: DEFAULT_DURATION,
  });
  const [customTimeInput, setCustomTimeInput] = useState(draft.time);
  const [timeValidationMessage, setTimeValidationMessage] = useState(draft.preValidated ? '✅ Horário disponível!' : '');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [saving, setSaving] = useState(false);

  const customerInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('customers')
      .select('*')
      .eq('barbershop_id', barbershopId)
      .order('name')
      .then(({ data }) => { if (!cancelled && data) setAllCustomers(data as Customer[]); });
    return () => { cancelled = true; };
  }, [barbershopId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        customerInputRef.current &&
        !customerInputRef.current.contains(event.target as Node)
      ) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCustomers = useMemo(() => {
    const term = newBooking.customerName.toLowerCase();
    if (term.length < 2) return [];
    return allCustomers.filter((c) => c.name.toLowerCase().includes(term));
  }, [newBooking.customerName, allCustomers]);

  const validateCustomTime = useCallback((time: string, duration?: number) => {
    if (!time || !newBooking.date || !newBooking.barber) {
      setTimeValidationMessage('');
      return;
    }
    const durationToUse = duration || newBooking.duration;
    if (isAvailable(newBooking.date, newBooking.barber, time, durationToUse)) {
      setTimeValidationMessage('✅ Horário disponível!');
      setNewBooking((prev) => ({ ...prev, time }));
    } else {
      const next = findNextFree(newBooking.date, newBooking.barber, time, durationToUse);
      setTimeValidationMessage(next ? `⚠️ Ocupado. Próximo livre: ${next}` : '❌ Sem horários disponíveis após este horário hoje.');
    }
  }, [newBooking.date, newBooking.barber, newBooking.duration, isAvailable, findNextFree]);

  const handleServiceChange = (serviceName: string) => {
    const selectedService = services.find((s) => s.name === serviceName);
    if (!selectedService) return;
    const duration = parseDurationMinutes(selectedService.duration);
    setNewBooking((prev) => ({
      ...prev,
      service: selectedService.name,
      price: Number(selectedService.price) || 0,
      duration,
    }));
    if (customTimeInput) validateCustomTime(customTimeInput, duration);
  };

  const handleCustomTimeChange = (time: string) => {
    setCustomTimeInput(time);
    validateCustomTime(time);
  };

  const handleUseSuggestedTime = () => {
    const match = timeValidationMessage.match(/(d{2}:d{2})/);
    if (!match) return;
    setCustomTimeInput(match[1]);
    setNewBooking((prev) => ({ ...prev, time: match[1] }));
    setTimeValidationMessage('✅ Horário disponível!');
  };

  const handleSelectCustomer = (customer: Customer) => {
    setNewBooking((prev) => ({ ...prev, customerName: customer.name, customerPhone: customer.phone }));
    setShowSuggestions(false);
  };

  const handleFinalizeEncaixe = async () => {
    if (!newBooking.customerName || !newBooking.service) return notify('⚠️ Preencha todos os campos obrigatórios!');
    if (!newBooking.time) return notify('⚠️ Selecione um horário válido!');
    if (!isAvailable(newBooking.date, newBooking.barber, newBooking.time, newBooking.duration)) {
      return notify('⚠️ Este horário já está ocupado ou há conflito de agenda.');
    }

    setSaving(true);
    try {
      const result = await onSave({
        ...newBooking,
        barbershop_id: barbershopId,
        status: 'confirmado',
        customerPhone: newBooking.customerPhone || 'Balcão',
        created_by_admin: true,
      });
      if (result && result.success === false) {
        notify('❌ ' + (result.error || 'Erro ao salvar agendamento.'));
        return;
      }
      onClose();
    } catch (error) {
      console.error('❌ Erro ao salvar:', error);
      notify('❌ Erro ao salvar agendamento.');
    } finally {
      setSaving(false);
    }
  };

  return (
      <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-[100] flex items-center justify-center p-4">
        <div className={compact ? "bg-gradient-to-br from-[#111827] to-[#0b1020] border border-white/15 w-full max-w-md rounded-3xl p-6 shadow-2xl font-black italic max-h-[90vh] overflow-y-auto custom-scrollbar" : "bg-gradient-to-br from-[#111827] to-[#0b1020] border border-white/15 w-full max-w-md rounded-[3rem] p-10 shadow-2xl font-black italic max-h-[90vh] overflow-y-auto custom-scrollbar"}>
          <div className={compact ? "flex justify-between items-center mb-6" : "flex justify-between items-center mb-8"}>
            <h3 className={compact ? "text-lg font-black text-white italic uppercase" : "text-2xl font-black text-white italic uppercase"}>
              Novo <span className="text-amber-300">Agendamento</span>
            </h3>
            <button
              onClick={onClose}
              className={compact ? "text-slate-300/60 hover:text-white transition-colors hover:rotate-90 transition-transform" : "text-slate-200/60 hover:text-white transition-all hover:rotate-90"}
            >
              <X size={compact ? 20 : 24} />
            </button>
          </div>

          <div className={compact ? "space-y-4 leading-none" : "space-y-6 leading-none"}>
            <div className="space-y-2 relative">
              <label className="text-amber-300 text-[10px] uppercase ml-2 flex justify-between items-center">
                <span>Cliente</span>
                {newBooking.customerPhone && newBooking.customerPhone !== 'Balcão' && (
                  <a
                    href={`https://wa.me/55${newBooking.customerPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-green-400 flex items-center gap-1 hover:text-green-300 transition-colors lowercase font-bold text-[9px]"
                  >
                    <Phone size={10} /> chamar no whatsapp
                  </a>
                )}
              </label>

              <div className="relative">
                <input
                  ref={customerInputRef}
                  className="w-full bg-white/5 border border-white/15 rounded-2xl p-4 text-white font-bold italic outline-none focus:border-amber-300/60 transition-all pr-10 shadow-inner"
                  placeholder={compact ? "Nome do cliente..." : "Ex: João Silva"}
                  value={newBooking.customerName}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={e => {
                    setNewBooking({ ...newBooking, customerName: e.target.value, customerPhone: '' });
                    setShowSuggestions(true);
                  }}
                />
                <Search size={16} className={compact ? "absolute right-4 top-1/2 -translate-y-1/2 text-slate-300/60" : "absolute right-4 top-1/2 -translate-y-1/2 text-slate-200/60"} />

                {showSuggestions && filteredCustomers.length > 0 && (
                  <div
                    ref={suggestionsRef}
                    className={compact ? "absolute z-[120] w-full bg-[#0b1020]/95 backdrop-blur-xl border border-white/15 rounded-2xl mt-2 max-h-52 overflow-y-auto shadow-2xl custom-scrollbar" : "absolute z-[120] w-full bg-[#0b1020]/95 backdrop-blur-xl border border-white/15 rounded-2xl mt-2 max-h-64 overflow-y-auto shadow-2xl custom-scrollbar"}
                  >
                    {filteredCustomers.map(customer => (
                      <button
                        key={customer.id}
                        type="button"
                        onClick={() => handleSelectCustomer(customer)}
                        className="w-full text-left p-4 hover:bg-amber-400/10 border-b border-white/10 last:border-0 transition-colors group"
                      >
                        <div className="flex justify-between items-center">
                          <span className={compact ? "text-white font-black uppercase text-xs italic group-hover:text-amber-300 transition-colors" : "text-white font-black uppercase text-sm italic group-hover:text-amber-300 transition-colors"}>
                            {customer.name}
                          </span>
                          <span className={compact ? "text-slate-200/70 font-mono text-[10px]" : "text-slate-200/70 font-mono text-[11px]"}>
                            {customer.phone}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {showSuggestions && newBooking.customerName.length >= 2 && filteredCustomers.length === 0 && (
                  <div
                    ref={suggestionsRef}
                    className="absolute z-[120] w-full bg-[#0b1020]/95 backdrop-blur-xl border border-white/15 rounded-2xl mt-2 p-4 shadow-2xl"
                  >
                    <p className={compact ? "text-slate-200/60 text-[10px] uppercase font-black italic" : "text-slate-200/60 text-[11px] uppercase font-black italic"}>
                      Nenhum cliente cadastrado com este nome
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className={compact ? "text-amber-300 text-[9px] uppercase ml-2" : "text-amber-300 text-[10px] uppercase ml-2"}>Serviço</label>
              <select
                className={compact ? "w-full bg-white/5 border border-white/15 rounded-2xl p-3 text-white text-sm font-bold italic outline-none focus:border-amber-300/60 transition-all appearance-none shadow-inner" : "w-full bg-white/5 border border-white/15 rounded-2xl p-4 text-white font-bold italic outline-none focus:border-amber-300/60 transition-all appearance-none shadow-inner"}
                value={newBooking.service}
                onChange={e => handleServiceChange(e.target.value)}
              >
                <option value="" disabled className="text-slate-400">{compact ? 'Selecione' : 'Selecione um serviço'}</option>
                {services.map(s => (
                  <option key={s.id} value={s.name} className="bg-[#0b1020] text-white">
                    {s.name} - R$ {Number(s.price).toFixed(2)} ({s.duration}min)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className={compact ? "text-amber-300 text-[9px] uppercase ml-2" : "text-amber-300 text-[10px] uppercase ml-2"}>{compact ? 'Duração (min)' : 'Duração (minutos)'}</label>
              <div className={compact ? "flex items-center gap-3 bg-white/5 border border-white/15 rounded-2xl p-3 focus-within:border-amber-300/60 transition-all shadow-inner" : "flex items-center gap-4 bg-white/5 border border-white/15 rounded-2xl p-4 focus-within:border-amber-300/60 transition-all shadow-inner"}>
                <Clock size={compact ? 16 : 20} className="text-amber-300" />
                <input
                  type="number"
                  step={5}
                  min={5}
                  className={compact ? "bg-transparent w-full text-white text-sm font-bold italic outline-none" : "bg-transparent w-full text-white font-bold italic outline-none"}
                  value={newBooking.duration}
                  onChange={e => {
                    const newDuration = parseInt(e.target.value, 10) || 30;
                    setNewBooking({ ...newBooking, duration: newDuration });
                    if (customTimeInput) validateCustomTime(customTimeInput, newDuration);
                  }}
                />
              </div>
              {newBooking.time && (
                <p className={compact ? "text-[8px] text-slate-200/60 ml-2" : "text-[9px] text-slate-200/60 ml-2"}>
                  {compact ? 'Término' : 'Término previsto'}: {minutesToTime(timeToMinutes(newBooking.time) + newBooking.duration)}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className={compact ? "text-amber-300 text-[9px] uppercase ml-2 flex items-center gap-1" : "text-amber-300 text-[10px] uppercase ml-2 flex items-center gap-2"}>
                <Clock size={compact ? 10 : 12} />
                Horário Personalizado
              </label>
              <input
                type="time"
                step="60"
                className={compact ? "w-full bg-white/5 border border-white/15 rounded-2xl p-3 text-white text-sm font-bold italic outline-none focus:border-amber-300/60 transition-all shadow-inner" : "w-full bg-white/5 border border-white/15 rounded-2xl p-4 text-white font-bold italic outline-none focus:border-amber-300/60 transition-all shadow-inner"}
                value={customTimeInput}
                onChange={e => handleCustomTimeChange(e.target.value)}
              />

              {timeValidationMessage && (
                <div className={`flex items-start ${compact ? 'gap-2 p-3 text-[9px]' : 'gap-3 p-4 text-[10px]'} rounded-xl backdrop-blur-sm border ${timeValidationMessage.startsWith('✅')
                  ? 'bg-green-500/10 text-green-300 border-green-400/25'
                  : timeValidationMessage.startsWith('⚠️')
                    ? 'bg-amber-500/10 text-amber-200 border-amber-400/25'
                    : 'bg-red-500/10 text-red-200 border-red-400/25'
                  }`}>
                  <AlertCircle size={compact ? 12 : 16} className="mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-bold">{timeValidationMessage}</p>
                    {timeValidationMessage.startsWith('⚠️') && (
                      <button
                        onClick={handleUseSuggestedTime}
                        className={compact ? "mt-2 px-3 py-1 bg-gradient-to-r from-amber-300 to-amber-400 text-black rounded-lg text-[8px] font-black uppercase hover:brightness-110 transition-all active:scale-95" : "mt-2 px-4 py-2 bg-gradient-to-r from-amber-300 to-amber-400 text-black rounded-xl text-[9px] font-black uppercase hover:brightness-110 transition-all shadow-lg"}
                      >
                        Usar este horário
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className={compact ? "text-[8px] text-slate-200/60 ml-2" : "text-[9px] text-slate-200/60 ml-2"}>
                💡 Digite qualquer horário. O sistema verificará disponibilidade automaticamente.
              </p>
            </div>

            <button
              onClick={handleFinalizeEncaixe}
              disabled={saving || !newBooking.customerName || !newBooking.service || !newBooking.time || !timeValidationMessage.startsWith('✅')}
              className={compact ? "w-full bg-gradient-to-r from-amber-300 to-amber-400 text-black py-4 rounded-2xl font-black uppercase text-xs italic hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-95" : "w-full bg-gradient-to-r from-amber-300 to-amber-400 text-black py-5 rounded-2xl font-black uppercase text-xs italic hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-amber-500/20"}
            >
              {saving ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 size={16} className="animate-spin" />
                  Salvando...
                </span>
              ) : (
                'Confirmar Encaixe'
              )}
            </button>
          </div>
        </div>
      </div>
  );
};

export default NewAppointmentModal;
