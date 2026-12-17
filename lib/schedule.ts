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
