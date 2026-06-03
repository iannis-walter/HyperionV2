import { describe, expect, it, vi } from 'vitest';
import { Scheduler } from './index.js';

function makeScheduler() {
  const calls: string[] = [];
  let n = 0;
  const sched = new Scheduler(
    {
      snapshot: () => {
        calls.push('snapshot');
        return 'ok-snapshot';
      },
      digest: () => {
        calls.push('digest');
        return 'ok-digest';
      },
      purge: () => 'ok-purge',
    },
    () => `t${++n}`,
  );
  return { sched, calls };
}

describe('Scheduler', () => {
  it('ajoute et liste des tâches', () => {
    const { sched } = makeScheduler();
    const t = sched.add({ name: 'Digest', cron: '*/30 * * * * *', type: 'digest' });
    expect(t.id).toBe('t1');
    expect(sched.list()).toHaveLength(1);
  });

  it('rejette une expression cron invalide', () => {
    const { sched } = makeScheduler();
    expect(() => sched.add({ name: 'x', cron: 'pas-cron', type: 'digest' })).toThrow();
  });

  it('exécute une tâche à l’instant correspondant et enregistre le résultat', () => {
    const { sched, calls } = makeScheduler();
    sched.add({ name: 'Snap', cron: '0 * * * * *', type: 'snapshot' }); // chaque minute à la sec 0
    const ran = sched.tick(new Date(2026, 5, 3, 10, 0, 0));
    expect(ran).toHaveLength(1);
    expect(calls).toEqual(['snapshot']);
    expect(sched.list()[0].lastRunSummary).toBe('ok-snapshot');
    expect(sched.list()[0].lastRunAt).toBeTypeOf('number');
  });

  it('ne ré-exécute pas deux fois dans la même seconde', () => {
    const { sched, calls } = makeScheduler();
    sched.add({ name: 'Snap', cron: '0 * * * * *', type: 'snapshot' });
    const at = new Date(2026, 5, 3, 10, 0, 0);
    sched.tick(at);
    sched.tick(at);
    expect(calls).toEqual(['snapshot']);
  });

  it('n’exécute pas hors planning', () => {
    const { sched, calls } = makeScheduler();
    sched.add({ name: 'Snap', cron: '0 0 * * *', type: 'snapshot' }); // minuit
    sched.tick(new Date(2026, 5, 3, 10, 0, 0));
    expect(calls).toEqual([]);
  });

  it('runNow exécute immédiatement', () => {
    const { sched, calls } = makeScheduler();
    const t = sched.add({ name: 'D', cron: '0 0 * * *', type: 'digest' });
    sched.runNow(t.id);
    expect(calls).toEqual(['digest']);
  });

  it('supprime une tâche', () => {
    const { sched } = makeScheduler();
    const t = sched.add({ name: 'D', cron: '0 0 * * *', type: 'digest' });
    expect(sched.remove(t.id)).toBe(true);
    expect(sched.list()).toHaveLength(0);
  });

  it('capture les erreurs d’un runner sans planter', () => {
    const sched = new Scheduler({
      snapshot: () => {
        throw new Error('boom');
      },
      digest: () => 'x',
      purge: () => 'x',
    });
    const t = sched.add({ name: 'S', cron: '0 0 * * *', type: 'snapshot' });
    sched.runNow(t.id);
    expect(sched.list()[0].lastRunSummary).toContain('échec: boom');
  });
});

// silence un éventuel timer si start() était appelé (non utilisé ici)
vi.useRealTimers();
