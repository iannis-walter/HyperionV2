import { describe, expect, it } from 'vitest';
import { parsePoints } from './query.js';

describe('parsePoints', () => {
  it('renvoie la valeur par défaut si le paramètre est absent', () => {
    expect(parsePoints(undefined, 600, 3600)).toBe(600);
    expect(parsePoints('', 600, 3600)).toBe(600);
  });

  it('accepte un entier valide', () => {
    expect(parsePoints('200', 600, 3600)).toBe(200);
  });

  it('rejette les valeurs non numériques ou non finies', () => {
    expect(parsePoints('abc', 600, 3600)).toBe(600);
    expect(parsePoints('Infinity', 600, 3600)).toBe(600);
  });

  it('ramène les valeurs nulles ou négatives à 1', () => {
    expect(parsePoints('-5', 600, 3600)).toBe(1);
    expect(parsePoints('0', 600, 3600)).toBe(1);
  });

  it('plafonne au maximum', () => {
    expect(parsePoints('999999', 600, 3600)).toBe(3600);
  });

  it('arrondit les décimales à l’entier inférieur', () => {
    expect(parsePoints('12.9', 600, 3600)).toBe(12);
  });
});
