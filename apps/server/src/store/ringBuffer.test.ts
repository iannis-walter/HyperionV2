import { describe, expect, it } from 'vitest';
import type { MetricSample } from '@hyperion/shared';
import { MetricStore } from './ringBuffer.js';

function sample(ts: number, cpu = 10): MetricSample {
  return {
    hostId: 'h1',
    ts,
    cpu,
    memUsed: 0,
    memTotal: 16 * 1024 ** 3,
    diskUsed: 0,
    diskTotal: 512 * 1024 ** 3,
    netRxBps: 0,
    netTxBps: 0,
    tempC: 40,
  };
}

describe('MetricStore', () => {
  it('respecte la capacité (fenêtre glissante)', () => {
    const store = new MetricStore(3);
    for (let i = 0; i < 5; i++) store.push(sample(i));
    const hist = store.history('h1');
    expect(hist).toHaveLength(3);
    expect(hist[0].ts).toBe(2);
    expect(hist[2].ts).toBe(4);
  });

  it('last() renvoie le dernier échantillon', () => {
    const store = new MetricStore(10);
    store.push(sample(1));
    store.push(sample(2));
    expect(store.last('h1')?.ts).toBe(2);
    expect(store.last('inconnu')).toBeNull();
  });

  it('downsample en préservant les pics', () => {
    const store = new MetricStore(100);
    for (let i = 0; i < 20; i++) store.push(sample(i, i === 10 ? 99 : 10));
    const reduced = store.history('h1', 5);
    expect(reduced.length).toBeLessThanOrEqual(5);
    // le pic CPU (99) doit survivre au downsampling
    expect(reduced.some((s) => s.cpu === 99)).toBe(true);
  });

  it.each([-5, 0, Number.NaN, Number.NEGATIVE_INFINITY, 0.5])(
    'ne boucle pas et reste borné avec maxPoints=%s',
    (maxPoints) => {
      const store = new MetricStore(100);
      for (let i = 0; i < 20; i++) store.push(sample(i));
      const hist = store.history('h1', maxPoints);
      expect(hist.length).toBeGreaterThan(0);
      expect(hist.length).toBeLessThanOrEqual(20);
    },
  );
});
