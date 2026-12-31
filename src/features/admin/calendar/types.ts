// Tipos e funções puras da agenda administrativa (AdminCalendarView).

export type ViewMode = 'day' | 'week';

export type Barber = {
  id?: string;
  name: string;
};

export type Customer = {
  id?: string;
  name: string;
  phone: string;
};

export type Service = {
  id: string;
  name: string;
  price: number | string;
  duration: number | string;
};

export type AppointmentStatus = 'confirmado' | 'finalizado' | 'cancelado' | string;

export type Appointment = {
  id: string;
  customerName: string;
  barber: string;
  time: string;
  service: string;
  price?: number;
  date: string;
  duration?: number | string;
  status?: AppointmentStatus;
  created_by_admin?: boolean;
  venda_id?: string | null;
  customerPhone?: string;
  payment_method?: string;
  pix_due?: number | null;
  pix_required?: boolean;
  pix_reported_at?: string | null;
  pix_paid_at?: string | null;
};

export interface SubscriberInfo {
  id: string;
  customer_id: string;
  plan_name: string;
  remaining_services: number;
}

/** Onde o modal de novo agendamento abre (clique num horário da grade). */
export interface BookingDraft {
  date: string;
  barber: string;
  barber_id?: string;
  time: string;
  /** horário já conferido como livre (ex.: sugestão aceita) */
  preValidated: boolean;
}

export type AvailabilityCheck = (date: string, barberName: string, time: string, durationMinutes: number) => boolean;
export type NextFreeFinder = (date: string, barberName: string, fromTime: string, durationMinutes: number) => string | null;
