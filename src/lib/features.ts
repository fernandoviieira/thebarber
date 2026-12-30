// Chaves de funcionalidades ligadas/desligadas no app.

/**
 * WhatsApp automático de agendamento criado/cancelado (edge function send-whatsapp).
 * Desligado enquanto o número da Evolution estiver sendo bloqueado. Para religar, mude aqui
 * e defina APPOINTMENT_WHATSAPP_ENABLED=true nos secrets das edge functions.
 * Lembrete e lista de espera (send-reminders) não dependem desta chave.
 */
export const APPOINTMENT_WHATSAPP_ENABLED = false;
