// Modal com os detalhes de um agendamento da agenda (finalizar, lembrete, excluir).
import React from 'react';
import { CheckCircle2, Crown, Phone, QrCode, ShieldCheck, User } from 'lucide-react';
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
  /** marca o Pix do cliente como recebido */
  onMarkPixPaid?: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const AppointmentDetailsModal: React.FC<AppointmentDetailsModalProps> = ({
  appointment,
  compact,
  paidWithPlan,
  durationMinutes,
  onFinalize,
  onMarkPixPaid,
  onDelete,
  onClose,
}) => (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
      <div className={compact ? "bg-gradient-to-br from-zinc-900 to-zinc-950 border border-white/15 w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center" : "bg-gradient-to-br from-zinc-900 to-zinc-950 border border-white/15 w-full max-w-sm rounded-3xl p-10 shadow-2xl text-center"}>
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

        <h4 className={compact ? "text-xl font-semibold text-white mb-1" : "text-2xl font-semibold text-white mb-2"}>{appointment.customerName}</h4>
        <p className={compact ? "text-slate-200/70 text-xs font-semibold mb-2" : "text-slate-200/70 text-xs font-semibold mb-2"}>
          {appointment.service}
        </p>
        <p className={compact ? "text-slate-200/70 text-xs mb-6" : "text-slate-200/70 text-xs mb-8"}>
          {appointment.time} - {minutesToTime(timeToMinutes(appointment.time) + durationMinutes)} ({durationMinutes}min)
        </p>

        {paidWithPlan && (
          <div className={compact ? "bg-purple-500/15 border border-purple-400/25 py-3 px-4 rounded-2xl mb-4" : "bg-purple-500/15 border border-purple-400/25 py-4 px-4 rounded-2xl mb-6"}>
            <div className={compact ? "flex items-center gap-2" : "flex items-center gap-2 justify-center"}>
              <Crown size={compact ? 16 : 18} className="text-purple-400" />
              <span className={compact ? "text-xs font-semibold text-purple-300" : "text-xs font-semibold text-purple-300"}>
                Pagamento via Plano
              </span>
            </div>
          </div>
        )}

        {!!appointment.pix_due && appointment.status !== 'finalizado' && (
          <div className={`text-left border rounded-2xl px-4 ${compact ? 'py-3 mb-4' : 'py-4 mb-6'} ${appointment.pix_paid_at ? 'bg-emerald-500/10 border-emerald-400/25' : 'bg-amber-500/10 border-amber-400/25'}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xs font-semibold text-white">
                <QrCode size={16} className={appointment.pix_paid_at ? 'text-emerald-300' : 'text-amber-300'} />
                {appointment.pix_required ? 'Sinal pelo Pix' : 'Pix adiantado'}
              </span>
              <span className="text-sm font-semibold text-white tabular-nums">
                {appointment.pix_due.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </span>
            </div>
            <p className={`mt-1 text-xs ${appointment.pix_paid_at ? 'text-emerald-200' : 'text-amber-100/90'}`}>
              {appointment.pix_paid_at
                ? 'Recebido. Desconte esse valor ao finalizar o atendimento.'
                : appointment.pix_reported_at
                  ? 'O cliente avisou que pagou. Confira no seu banco.'
                  : appointment.pix_required
                    ? 'O cliente ainda não avisou que pagou o sinal.'
                    : 'O cliente pode pagar adiantado ou na barbearia.'}
            </p>
            {!appointment.pix_paid_at && onMarkPixPaid && (
              <button
                onClick={onMarkPixPaid}
                className="mt-3 w-full rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                Marcar Pix recebido
              </button>
            )}
          </div>
        )}

        {appointment.status === 'finalizado' ? (
          <div className={compact ? "bg-emerald-500/15 border border-emerald-400/25 py-4 px-4 rounded-2xl mb-6" : "bg-emerald-500/15 border border-emerald-400/25 py-5 px-6 rounded-2xl mb-8"}>
            <div className={compact ? "flex items-center gap-2" : "flex items-center gap-3"}>
              <div className="bg-white/15 p-2 rounded-full">
                <ShieldCheck size={compact ? 16 : 20} className="text-white" />
              </div>
              <div className="text-left">
                <p className={compact ? "text-white text-xs font-semibold leading-none" : "text-white text-[12px] font-semibold leading-none"}>Pagamento Confirmado</p>
                <p className={compact ? "text-emerald-100/70 text-xs mt-1 font-mono" : "text-emerald-100/70 text-xs mt-1 font-mono"}>
                  ID: {appointment.venda_id || 'N/A'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <button
              onClick={onFinalize}
              className={compact ? "w-full bg-gradient-to-r from-green-400 to-green-500 hover:from-green-500 hover:to-green-600 text-black py-3 rounded-2xl font-semibold text-xs flex items-center justify-center gap-2 transition-all mb-3 active:scale-95" : "w-full bg-gradient-to-r from-green-400 to-green-500 hover:from-green-500 hover:to-green-600 text-black py-4 rounded-2xl font-semibold text-xs flex items-center justify-center gap-2 transition-all mb-4"}
            >
              <CheckCircle2 size={compact ? 14 : 16} /> Finalizar Atendimento
            </button>

            {appointment.customerPhone && appointment.customerPhone !== 'Balcão' && (
              <a
                href={`https://wa.me/55${appointment.customerPhone.replace(/\D/g, '')}?text=Olá ${appointment.customerName}, confirmando seu horário na Barbearia para o dia ${format(parseISO(appointment.date), 'dd/MM')} às ${appointment.time}.`}
                target="_blank"
                rel="noopener noreferrer"
                className={compact ? "w-full bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] py-3 rounded-2xl font-semibold text-xs flex items-center justify-center gap-2 transition-all border border-[#25D366]/35 mb-3 active:scale-95" : "w-full bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] py-4 rounded-2xl font-semibold text-xs flex items-center justify-center gap-2 transition-all border border-[#25D366]/35 mb-4"}
              >
                <Phone size={14} /> Enviar Lembrete WhatsApp
              </a>
            )}
          </>
        )}

        <div className={compact ? "grid grid-cols-2 gap-3" : "grid grid-cols-2 gap-4"}>
          <button
            onClick={onClose}
            className={compact ? "bg-white/8 text-white py-3 rounded-2xl font-semibold text-xs hover:bg-white/12 transition-all active:scale-95 border border-white/12" : "bg-white/8 text-white py-4 rounded-2xl font-semibold text-xs hover:bg-white/12 transition-all border border-white/12"}
          >
            Fechar
          </button>

          {appointment.status !== 'finalizado' && (
            <button
              onClick={onDelete}
              className={compact ? "bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white py-3 rounded-2xl font-semibold text-xs transition-all active:scale-95" : "bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white py-4 rounded-2xl font-semibold text-xs transition-all"}
            >
              Excluir
            </button>
          )}
        </div>
      </div>
    </div>
);

export default AppointmentDetailsModal;
