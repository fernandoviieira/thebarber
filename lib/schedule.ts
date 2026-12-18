// Funções puras de agenda (horários em "HH:MM", durações em minutos).

export const DEFAULT_DURATION = 30;

export const normalizeName = (v?: string) => (v || '').trim().toLowerCase();

export const timeToMinutes = (timeStr: string): number => {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

export const minutesToTime = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

/** "45 min" | "45" | 45 -> 45; inválido/vazio -> fallback */
export const parseDurationMinutes = (raw: unknown, fallback = DEFAULT_DURATION): number => {
  if (raw == null || raw === '') return fallback;
  const d = typeof raw === 'string' ? parseInt(raw.replace(/\D/g, ''), 10) : Number(raw);
  return Number.isFinite(d) && d > 0 ? d : fallback;
};

export interface BusyInterval {
  start: number;
  end: number;
  appointmentId: string;
}

/** O intervalo [start, start+duration) não colide com nenhum ocupado? */
export const isIntervalFree = (
  intervals: BusyInterval[] | undefined,
  startTime: string,
  durationMinutes: number,
  ignoreAppointmentId?: string,
): boolean => {
  if (!intervals || intervals.length === 0) return true;
  const start = timeToMinutes(startTime);
  const end = start + durationMinutes;
  return !intervals.some(
    (i) => !(ignoreAppointmentId && i.appointmentId === ignoreAppointmentId) && start < i.end && end > i.start,
  );
};

/** Primeiro horário livre a partir de fromTime (passo de 5 min) que termina até closingTime. */
export const findNextFreeTime = (
  intervals: BusyInterval[] | undefined,
  fromTime: string,
  durationMinutes: number,
  closingTime: string,
): string | null => {
  const endOfDay = timeToMinutes(closingTime);
  for (let m = timeToMinutes(fromTime); m + durationMinutes <= endOfDay; m += 5) {
    const t = minutesToTime(m);
    if (isIntervalFree(intervals, t, durationMinutes)) return t;
  }
  return null;
};

/**
 * Data YYYY-MM-DD pelo calendário local do aparelho (não UTC).
 * toISOString() converte para UTC: depois das 21h em Brasília já seria o dia seguinte.
 */
export const toLocalISODate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Data (YYYY-MM-DD) e hora (HH:MM) atuais em Brasília, independente do fuso do aparelho */
export const brasiliaNow = (now: Date = new Date()): { date: string; time: string } => {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const time = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(now);
  return { date, time };
};

/** Minutos entre "agora" e o início do agendamento (negativo se já passou) */
export const minutesUntil = (date: string, time: string, now: { date: string; time: string }): number => {
  const dayMinutes = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, dd) / 60000;
  };
  return dayMinutes(date) + timeToMinutes(time) - (dayMinutes(now.date) + timeToMinutes(now.time));
};

/** Mesma regra do banco (appointments_client_guard): cancela só com a antecedência mínima da loja */
export const canClientCancel = (
  date: string, time: string, minCancelHours: number, now: { date: string; time: string },
): boolean => minCancelHours <= 0 || minutesUntil(date, time, now) >= minCancelHours * 60;
