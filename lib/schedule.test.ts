import { describe, expect, it } from 'vitest';
import { findNextFreeTime, isIntervalFree, minutesToTime, parseDurationMinutes, timeToMinutes } from './schedule';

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
