import type { ScheduledTask, TaskType } from '@hyperion/shared';
import { cronMatch, isValidCron, parseCron, type CronFields } from './cron.js';

/**
 * Scheduler interne : exécute des tâches récurrentes SÛRES (pas d'action
 * destructive, pas d'exécution distante) selon une expression cron.
 *
 * La logique d'ordonnancement (compilation cron, anti-double-exécution,
 * cycle de vie) est ici ; les effets concrets sont des `runners` injectés
 * par le serveur (snapshot, digest d'alertes, purge d'historique).
 */
export class Scheduler {
  private readonly tasks = new Map<string, ScheduledTask>();
  private readonly compiled = new Map<string, CronFields>();
  private readonly lastSec = new Map<string, number>();
  private seq = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly runners: Record<TaskType, () => string>,
    private readonly idFactory: () => string = () => `task-${++this.seq}`,
  ) {}

  list(): ScheduledTask[] {
    return [...this.tasks.values()];
  }

  add(input: { name: string; cron: string; type: TaskType; enabled?: boolean }): ScheduledTask {
    if (!isValidCron(input.cron)) throw new Error(`expression cron invalide: "${input.cron}"`);
    const task: ScheduledTask = {
      id: this.idFactory(),
      name: input.name,
      cron: input.cron,
      type: input.type,
      enabled: input.enabled ?? true,
    };
    this.tasks.set(task.id, task);
    this.compiled.set(task.id, parseCron(task.cron));
    return task;
  }

  remove(id: string): boolean {
    this.compiled.delete(id);
    this.lastSec.delete(id);
    return this.tasks.delete(id);
  }

  /** Exécute immédiatement une tâche (action d'opérateur authentifié). */
  runNow(id: string): ScheduledTask | null {
    const task = this.tasks.get(id);
    if (!task) return null;
    this.execute(task);
    return task;
  }

  /** Évalue toutes les tâches à `now` ; retourne celles qui ont été exécutées. */
  tick(now: Date): ScheduledTask[] {
    const ran: ScheduledTask[] = [];
    const secKey = Math.floor(now.getTime() / 1000);
    for (const task of this.tasks.values()) {
      if (!task.enabled) continue;
      const fields = this.compiled.get(task.id);
      if (!fields || !cronMatch(fields, now)) continue;
      if (this.lastSec.get(task.id) === secKey) continue; // déjà exécutée cette seconde
      this.lastSec.set(task.id, secKey);
      this.execute(task);
      ran.push(task);
    }
    return ran;
  }

  start(): void {
    this.timer = setInterval(() => this.tick(new Date()), 1000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private execute(task: ScheduledTask): void {
    let summary: string;
    try {
      summary = this.runners[task.type]();
    } catch (err) {
      summary = `échec: ${(err as Error).message}`;
    }
    task.lastRunAt = Date.now();
    task.lastRunSummary = summary;
  }
}
