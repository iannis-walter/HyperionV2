import { describe, expect, it } from 'vitest';
import { pct } from '@hyperion/shared';
import { Simulator } from './index.js';

describe('Simulator', () => {
  it('expose 6 hôtes, tous sains au départ', () => {
    const sim = new Simulator(undefined, 1, 0);
    const hosts = sim.hosts();
    expect(hosts).toHaveLength(6);
    expect(hosts.every((h) => h.status === 'online')).toBe(true);
    expect(hosts.map((h) => h.id)).toContain('web-03');
  });

  it('est déterministe à seed égale (démo reproductible)', () => {
    const a = new Simulator(undefined, 42, 0);
    const b = new Simulator(undefined, 42, 0);
    expect(a.sample(10_000)).toEqual(b.sample(10_000));
  });

  it('diverge avec une seed différente', () => {
    const a = new Simulator(undefined, 1, 0);
    const b = new Simulator(undefined, 2, 0);
    expect(a.sample(10_000)).not.toEqual(b.sample(10_000));
  });

  it('fait monter la mémoire de web-03 pendant son incident', () => {
    const sim = new Simulator(undefined, 7, 0);
    const memAt = (ms: number) => {
      const s = sim.sample(ms).find((x) => x.hostId === 'web-03')!;
      return pct(s.memUsed, s.memTotal);
    };
    const early = memAt(1_000); // avant l'incident (démarre à 8 s)
    const peak = memAt(60_000); // au plateau
    expect(peak).toBeGreaterThan(early + 30);
    expect(peak).toBeGreaterThan(90);
  });

  it('signale l’incident actif avec sa cause', () => {
    const sim = new Simulator(undefined, 7, 0);
    sim.sample(60_000); // alimente l'état temporel
    const inc = sim.activeIncident('web-03', 60_000);
    expect(inc).toEqual({ label: 'nightly-backup', metric: 'mem' });
    expect(sim.activeIncident('web-01', 60_000)).toBeNull();
  });

  it('rejoue les incidents périodiquement', () => {
    const sim = new Simulator(undefined, 7, 0);
    // période 150 s : l'incident web-03 est de nouveau actif un cycle plus tard.
    expect(sim.activeIncident('web-03', 60_000)).not.toBeNull();
    expect(sim.activeIncident('web-03', 60_000 + 150_000)).not.toBeNull();
  });

  it('met un hôte en coupure et l’omet du flux', () => {
    const sim = new Simulator(undefined, 7, 0);
    // edge-01 : coupure de 70 à 86 s.
    expect(sim.isOffline('edge-01', 60_000)).toBe(false);
    expect(sim.isOffline('edge-01', 75_000)).toBe(true);
    const ids = sim.sample(75_000).map((s) => s.hostId);
    expect(ids).not.toContain('edge-01');
    expect(ids).toContain('web-03');
  });
});
