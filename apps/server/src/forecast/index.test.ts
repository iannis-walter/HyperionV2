import { describe, expect, it } from 'vitest';
import type { MetricSample } from '@hyperion/shared';
import { forecast } from './index.js';

const GIB = 1024 ** 3;

function series(memUsedAt: (i: number) => number, n = 60): MetricSample[] {
  return Array.from({ length: n }, (_, i) => ({
    hostId: 'h',
    ts: i * 1000,
    cpu: 10,
    memUsed: memUsedAt(i),
    memTotal: 16 * GIB,
    diskUsed: 100 * GIB,
    diskTotal: 512 * GIB,
    netRxBps: 0,
    netTxBps: 0,
    tempC: 45,
  }));
}

describe('forecast', () => {
  it('renvoie null sans assez de points', () => {
    expect(forecast(series(() => 4 * GIB, 3), 'mem', 0)).toBeNull();
  });

  it('projette une saturation pour une mémoire en hausse linéaire', () => {
    // 8 Gio + 0.1 Gio/s → atteint 16 Gio en ~80 s
    const hist = series((i) => (8 + i * 0.1) * GIB);
    const f = forecast(hist, 'mem', 60_000)!;
    expect(f.slopePctPerMin).toBeGreaterThan(0);
    expect(f.r2).toBeGreaterThan(0.99); // hausse parfaitement linéaire
    expect(f.etaSaturation).not.toBeNull();
    expect(f.etaSaturation!).toBeGreaterThan(60_000);
  });

  it('ne projette pas de saturation pour une métrique stable', () => {
    const f = forecast(series(() => 6 * GIB), 'mem', 60_000)!;
    expect(f.etaSaturation).toBeNull();
    expect(Math.abs(f.slopePctPerMin)).toBeLessThan(0.01);
  });
});
