import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  pct,
  riskFromSample,
  type MetricSample,
} from './index.js';

function sample(over: Partial<MetricSample> = {}): MetricSample {
  return {
    hostId: 'h',
    ts: 0,
    cpu: 10,
    memUsed: 4 * 1024 ** 3,
    memTotal: 16 * 1024 ** 3,
    diskUsed: 100 * 1024 ** 3,
    diskTotal: 512 * 1024 ** 3,
    netRxBps: 0,
    netTxBps: 0,
    tempC: 45,
    ...over,
  };
}

describe('pct', () => {
  it('calcule un pourcentage', () => {
    expect(pct(50, 200)).toBe(25);
  });
  it('renvoie 0 si le total est nul (pas de division par zéro)', () => {
    expect(pct(10, 0)).toBe(0);
  });
});

describe('riskFromSample', () => {
  it('healthy quand tout est bas', () => {
    expect(riskFromSample(sample({ cpu: 20 }))).toBe('healthy');
  });
  it('warning à partir de 75 % CPU', () => {
    expect(riskFromSample(sample({ cpu: 80 }))).toBe('warning');
  });
  it('critical à partir de 90 % sur une métrique', () => {
    expect(riskFromSample(sample({ cpu: 95 }))).toBe('critical');
  });
  it('critical via la mémoire', () => {
    expect(riskFromSample(sample({ memUsed: 15 * 1024 ** 3, memTotal: 16 * 1024 ** 3 }))).toBe('critical');
  });
  it('critical via la température', () => {
    expect(riskFromSample(sample({ tempC: 90 }))).toBe('critical');
  });
});

describe('formatBytes', () => {
  it('octets bruts sous 1 Kio', () => {
    expect(formatBytes(512)).toBe('512 o');
  });
  it('met à l’échelle en Gio', () => {
    expect(formatBytes(2 * 1024 ** 3)).toBe('2.0 Gio');
  });
});
