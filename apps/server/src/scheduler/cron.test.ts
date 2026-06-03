import { describe, expect, it } from 'vitest';
import { cronMatch, isValidCron, parseCron } from './cron.js';

describe('parseCron', () => {
  it('développe * en plage complète', () => {
    expect(parseCron('* * * * *').min).toHaveLength(60);
  });
  it('développe les pas */n', () => {
    expect(parseCron('*/15 * * * *').min).toEqual([0, 15, 30, 45]);
  });
  it('développe ranges et listes', () => {
    expect(parseCron('1-3,10 * * * *').min).toEqual([1, 2, 3, 10]);
  });
  it('gère 6 champs (secondes)', () => {
    expect(parseCron('*/10 * * * * *').sec).toEqual([0, 10, 20, 30, 40, 50]);
  });
  it('rejette les expressions invalides', () => {
    expect(isValidCron('* * *')).toBe(false);
    expect(isValidCron('99 * * * *')).toBe(false);
    expect(isValidCron('*/15 * * * *')).toBe(true);
  });
});

describe('cronMatch', () => {
  // 2026-06-03 est un mercredi (getDay() === 3).
  const wed = new Date(2026, 5, 3, 14, 30, 0);

  it('matche minute précise', () => {
    expect(cronMatch(parseCron('30 14 * * *'), wed)).toBe(true);
    expect(cronMatch(parseCron('31 14 * * *'), wed)).toBe(false);
  });
  it('matche un pas */30 en secondes', () => {
    expect(cronMatch(parseCron('*/30 * * * * *'), new Date(2026, 5, 3, 14, 30, 30))).toBe(true);
    expect(cronMatch(parseCron('*/30 * * * * *'), new Date(2026, 5, 3, 14, 30, 31))).toBe(false);
  });
  it('matche le jour de la semaine', () => {
    expect(cronMatch(parseCron('30 14 * * 3'), wed)).toBe(true); // mercredi
    expect(cronMatch(parseCron('30 14 * * 1'), wed)).toBe(false); // lundi
  });
});
