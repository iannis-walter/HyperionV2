import { afterEach, describe, expect, it } from 'vitest';
import type { MetricSample } from '@hyperion/shared';
import { SqliteStore } from './sqlite.js';

const GIB = 1024 ** 3;

function sample(ts: number, hostId = 'h1'): MetricSample {
  return {
    hostId,
    ts,
    cpu: ts % 100,
    memUsed: 4 * GIB,
    memTotal: 16 * GIB,
    diskUsed: 100 * GIB,
    diskTotal: 512 * GIB,
    netRxBps: 1000,
    netTxBps: 500,
    tempC: 45.5,
  };
}

let store: SqliteStore;
afterEach(() => store?.close());

describe('SqliteStore', () => {
  it('persiste et relit dans l’ordre chronologique', () => {
    store = new SqliteStore(':memory:');
    store.insertMany([sample(1), sample(2), sample(3)]);
    const hist = store.history('h1');
    expect(hist.map((s) => s.ts)).toEqual([1, 2, 3]);
    expect(hist[0].memTotal).toBe(16 * GIB);
    expect(hist[0].tempC).toBe(45.5);
  });

  it('limite aux N plus récents', () => {
    store = new SqliteStore(':memory:');
    store.insertMany(Array.from({ length: 50 }, (_, i) => sample(i)));
    const hist = store.history('h1', 10);
    expect(hist).toHaveLength(10);
    expect(hist[0].ts).toBe(40);
    expect(hist[9].ts).toBe(49);
  });

  it('isole les hôtes', () => {
    store = new SqliteStore(':memory:');
    store.insertMany([sample(1, 'a'), sample(2, 'b'), sample(3, 'a')]);
    expect(store.history('a').map((s) => s.ts)).toEqual([1, 3]);
    expect(store.history('b').map((s) => s.ts)).toEqual([2]);
  });
});
