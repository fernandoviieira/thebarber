import { describe, expect, it } from 'vitest';
import { brasiliaNow, canClientCancel, findNextFreeTime, isIntervalFree, minutesToTime, minutesUntil, parseDurationMinutes, timeToMinutes, toLocalISODate } from './schedule';

const busy = [
  { start: timeToMinutes('10:00'), end: timeToMinutes('10:30'), appointmentId: 'a' },
  { start: timeToMinutes('11:00'), end: timeToMinutes('11:45'), appointmentId: 'b' },
];

describe('schedule', () => {
  it('converte horários', () => {
    expect(timeToMinutes('09:05')).toBe(545);
    expect(minutesToTime(545)).toBe('09:05');
  });

  it('interpreta durações', () => {
    expect(parseDurationMinutes('45 min')).toBe(45);
    expect(parseDurationMinutes(20)).toBe(20);
    expect(parseDurationMinutes('')).toBe(30);
    expect(parseDurationMinutes(null)).toBe(30);
    expect(parseDurationMinutes('abc')).toBe(30);
    expect(parseDurationMinutes(0)).toBe(30);
  });

  it('detecta sobreposição sem contar encostar', () => {
    expect(isIntervalFree(busy, '09:30', 30)).toBe(true);   // termina 10:00
    expect(isIntervalFree(busy, '09:45', 30)).toBe(false);  // invade 10:00
    expect(isIntervalFree(busy, '10:30', 30)).toBe(true);   // 10:30-11:00
    expect(isIntervalFree(busy, '10:30', 31)).toBe(false);
    expect(isIntervalFree(busy, '10:15', 10, 'a')).toBe(true); // ignorando o próprio
    expect(isIntervalFree(undefined, '10:00', 30)).toBe(true);
  });

  it('acha o próximo horário livre', () => {
    expect(findNextFreeTime(busy, '10:00', 30, '20:00')).toBe('10:30');
    expect(findNextFreeTime(busy, '10:00', 45, '20:00')).toBe('11:45');
    expect(findNextFreeTime(busy, '11:30', 30, '12:00')).toBe(null); // 11:45+30 passa do fechamento
  });
});

describe('cancelamento com antecedência', () => {
  const now = { date: '2026-12-17', time: '22:30' };

  it('conta minutos atravessando a meia-noite e o mês', () => {
    expect(minutesUntil('2026-12-18', '00:30', now)).toBe(120);
    expect(minutesUntil('2027-01-01', '09:00', { date: '2026-12-31', time: '09:00' })).toBe(24 * 60);
    expect(minutesUntil('2026-12-17', '22:00', now)).toBe(-30);
  });

  it('respeita o prazo mínimo da loja', () => {
    expect(canClientCancel('2026-12-18', '00:30', 0, now)).toBe(true);
    expect(canClientCancel('2026-12-18', '00:30', 2, now)).toBe(true);
    expect(canClientCancel('2026-12-18', '00:29', 2, now)).toBe(false);
    expect(canClientCancel('2026-12-18', '22:30', 24, now)).toBe(true);
    expect(canClientCancel('2026-12-18', '22:29', 24, now)).toBe(false);
  });

  it('brasiliaNow usa o fuso de Brasília', () => {
    // 2026-12-18 01:15 UTC = 2026-12-17 22:15 em Brasília (UTC-3)
    expect(brasiliaNow(new Date('2026-12-18T01:15:00Z'))).toEqual({ date: '2026-12-17', time: '22:15' });
  });
  it('toLocalISODate usa o dia do calendário local, não UTC', () => {
    // 23:30 local continua sendo o mesmo dia, em qualquer fuso
    expect(toLocalISODate(new Date(2026, 11, 17, 23, 30))).toBe('2026-12-17');
    expect(toLocalISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
