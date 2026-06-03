import { describe, expect, it } from 'vitest';
import type { MetricSample } from '@hyperion/shared';
import { MetricStore } from '../store/ringBuffer.js';
import { RulesEngine } from './index.js';

const GIB = 1024 ** 3;

function sample(over: Partial<MetricSample> = {}): MetricSample {
  return {
    hostId: 'web-03',
    ts: 0,
    cpu: 10,
    memUsed: 4 * GIB,
    memTotal: 16 * GIB,
    diskUsed: 100 * GIB,
    diskTotal: 512 * GIB,
    netRxBps: 0,
    netTxBps: 0,
    tempC: 45,
    ...over,
  };
}

describe('RulesEngine', () => {
  it('ouvre une alerte critique mémoire avec narrative', () => {
    const store = new MetricStore(100);
    const rules = new RulesEngine(store);
    const s = sample({ memUsed: 15.4 * GIB });
    store.push(s);
    const res = rules.evaluate([s], 1000);
    expect(res.opened).toHaveLength(1);
    expect(res.opened[0].severity).toBe('critical');
    expect(res.opened[0].metric).toBe('mem');
    expect(res.opened[0].narrative).toMatch(/[Ff]uite mémoire/);
  });

  it('injecte la cause probable fournie par le simulateur', () => {
    const store = new MetricStore(100);
    const rules = new RulesEngine(store, () => ({ label: 'nightly-backup', metric: 'mem' }));
    const s = sample({ memUsed: 15.4 * GIB });
    store.push(s);
    const res = rules.evaluate([s], 1000);
    expect(res.opened[0].narrative).toContain('nightly-backup');
  });

  it('escalade de warning vers critical sans ré-ouvrir', () => {
    const store = new MetricStore(100);
    const rules = new RulesEngine(store);
    const warn = sample({ memUsed: 12.6 * GIB }); // ~78 %
    rules.evaluate([warn], 1000);
    expect(rules.openAlerts()[0].severity).toBe('warning');

    const crit = sample({ memUsed: 15.4 * GIB }); // ~96 %
    const res = rules.evaluate([crit], 2000);
    expect(res.opened).toHaveLength(0);
    expect(res.updated).toHaveLength(1);
    expect(res.updated[0].severity).toBe('critical');
  });

  it('résout l’alerte quand la métrique repasse sous le seuil de sortie', () => {
    const store = new MetricStore(100);
    const rules = new RulesEngine(store);
    rules.evaluate([sample({ memUsed: 15.4 * GIB })], 1000);
    const res = rules.evaluate([sample({ memUsed: 6 * GIB })], 2000); // ~37 %
    expect(res.resolved).toHaveLength(1);
    expect(res.resolved[0].state).toBe('resolved');
    expect(res.resolved[0].resolvedAt).toBe(2000);
    expect(rules.openAlerts()).toHaveLength(0);
  });

  it('estime un horizon de saturation quand la mémoire grimpe', () => {
    const store = new MetricStore(100);
    const rules = new RulesEngine(store);
    // historique en hausse réelle : +0.5 Gio/s sur 10 s
    for (let i = 0; i <= 10; i++) {
      store.push(sample({ ts: i * 1000, memUsed: (10 + i * 0.5) * GIB }));
    }
    const last = sample({ ts: 10_000, memUsed: 15 * GIB });
    const res = rules.evaluate([last], 10_000);
    expect(res.opened[0].etaSaturation).toBeGreaterThan(10_000);
  });

  it('ne déclenche rien quand tout est sain', () => {
    const store = new MetricStore(100);
    const rules = new RulesEngine(store);
    const res = rules.evaluate([sample()], 1000);
    expect(res.opened).toHaveLength(0);
    expect(rules.openAlerts()).toHaveLength(0);
  });
});
