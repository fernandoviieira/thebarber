// Modal com os detalhes de um agendamento da agenda (finalizar, lembrete, excluir).
import React from 'react';
import { CheckCircle2, Crown, Phone, ShieldCheck, User } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { minutesToTime, timeToMinutes } from '@/lib/schedule';
import type { Appointment } from './types';

interface AppointmentDetailsModalProps {
  appointment: Appointment;
  /** layout compacto (celular) */
  compact: boolean;
  paidWithPlan: boolean;
  durationMinutes: number;
  onFinalize: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const AppointmentDetailsModal: React.FC<AppointmentDetailsModalProps> = ({
  appointment,
  compact,
  paidWithPlan,
  durationMinutes,
  onFinalize,
  onDelete,
  onClose,
}) => (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
      <div className={compact ? "bg-gradient-to-br from-[#111827] to-[#0b1020] border border-white/15 w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center" : "bg-gradient-to-br from-[#111827] to-[#0b1020] border border-white/15 w-full max-w-sm rounded-[3rem] p-10 shadow-2xl text-center"}>
        <div className={compact ? "flex justify-center mb-4" : "flex justify-center mb-6"}>
          <div className={`${compact ? 'p-4' : 'p-5'} rounded-full
            ${appointment.status === 'finalizado'
              ? 'bg-emerald-500/15 text-emerald-300'
              : paidWithPlan
                ? 'bg-purple-500/15 text-purple-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}>
            {appointment.status === 'finalizado' ? (
              <ShieldCheck size={compact ? 32 : 40} />
            ) : paidWithPlan ? (
              <Crown size={compact ? 32 : 40} />
            ) : (
              <User size={compact ? 32 : 40} />
            )}
          </div>
        </div>

        <h4 className={compact ? "text-xl font-black text-white uppercase italic mb-1" : "text-2xl font-black text-white uppercase italic mb-2"}>{appointment.customerName}</h4>
        <p className={compact ? "text-slate-200/70 text-[9px] font-black uppercase tracking-wider mb-2" : "text-slate-200/70 text-[10px] font-black uppercase tracking-[0.2em] mb-2"}>
          {appointment.service}
        </p>
        <p className={compact ? "text-slate-200/70 text-[9px] mb-6" : "text-slate-200/70 text-[9px] mb-8"}>
          {appointment.time} - {minutesToTime(timeToMinutes(appointment.time) + durationMinutes)} ({durationMinutes}min)
        </p>

        {paidWithPlan && (
          <div className={compact ? "bg-purple-500/15 border border-purple-400/25 py-3 px-4 rounded-2xl mb-4" : "bg-purple-500/15 border border-purple-400/25 py-4 px-4 rounded-2xl mb-6"}>
            <div className={compact ? "flex items-center gap-2" : "flex items-center gap-2 justify-center"}>
              <Crown size={compact ? 16 : 18} className="text-purple-400" />
              <span className={compact ? "text-[9px] font-black text-purple-300 uppercase" : "text-[10px] font-black text-purple-300 uppercase"}>
                Pagamento via Plano
              </span>
            </div>
          </div>
        )}

        {appointment.status === 'finalizado' ? (
          <div className={compact ? "bg-emerald-500/15 border border-emerald-400/25 py-4 px-4 rounded-2xl mb-6" : "bg-emerald-500/15 border border-emerald-400/25 py-5 px-6 rounded-2xl mb-8"}>
            <div className={compact ? "flex items-center gap-2" : "flex items-center gap-3"}>
              <div className="bg-white/15 p-2 rounded-full">
                <ShieldCheck size={compact ? 16 : 20} className="text-white" />
              </div>
              <div className="text-left">
                <p className={compact ? "text-white text-[11px] font-black uppercase italic leading-none" : "text-white text-[12px] font-black uppercase italic leading-none"}>Pagamento Confirmado</p>
                <p className={compact ? "text-emerald-100/70 text-[8px] mt-1 font-mono uppercase tracking-wider" : "text-emerald-100/70 text-[9px] mt-1 font-mono uppercase tracking-wider"}>
                  ID: {appointment.venda_id || 'N/A'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <button
              onClick={onFinalize}
              className={compact ? "w-full bg-gradient-to-r from-green-400 to-green-500 hover:from-green-500 hover:to-green-600 text-black py-3 rounded-2xl font-black uppercase text-[10px] flex items-center justify-center gap-2 transition-all mb-3 active:scale-95" : "w-full bg-gradient-to-r from-green-400 to-green-500 hover:from-green-500 hover:to-green-600 text-black py-4 rounded-2xl font-black uppercase text-[10px] flex items-center justify-center gap-2 transition-all mb-4"}
            >
              <CheckCircle2 size={compact ? 14 : 16} /> Finalizar Atendimento
            </button>

            {appointment.customerPhone && appointment.customerPhone !== 'Balcão' && (
              <a
                href={`https://wa.me/55${appointment.customerPhone.replace(/\D/g, '')}?text=Olá ${appointment.customerName}, confirmando seu horário na Barbearia para o dia ${format(parseISO(appointment.date), 'dd/MM')} às ${appointment.time}.`}
                target="_blank"
                rel="noopener noreferrer"
                className={compact ? "w-full bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] py-3 rounded-2xl font-black uppercase text-[10px] flex items-center justify-center gap-2 transition-all border border-[#25D366]/35 mb-3 active:scale-95" : "w-full bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] py-4 rounded-2xl font-black uppercase text-[10px] flex items-center justify-center gap-2 transition-all border border-[#25D366]/35 mb-4"}
              >
                <Phone size={14} /> Enviar Lembrete WhatsApp
              </a>
            )}
          </>
        )}

        <div className={compact ? "grid grid-cols-2 gap-3" : "grid grid-cols-2 gap-4"}>
          <button
            onClick={onClose}
            className={compact ? "bg-white/8 text-white py-3 rounded-2xl font-black uppercase text-[9px] hover:bg-white/12 transition-all active:scale-95 border border-white/12" : "bg-white/8 text-white py-4 rounded-2xl font-black uppercase text-[10px] hover:bg-white/12 transition-all border border-white/12"}
          >
            Fechar
          </button>

          {appointment.status !== 'finalizado' && (
            <button
              onClick={onDelete}
              className={compact ? "bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white py-3 rounded-2xl font-black uppercase text-[9px] transition-all active:scale-95" : "bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white py-4 rounded-2xl font-black uppercase text-[10px] transition-all"}
            >
              Excluir
            </button>
          )}
        </div>
      </div>
    </div>
);

export default AppointmentDetailsModal;
