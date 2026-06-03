import type { MetricSample, SshHostInfo } from '@hyperion/shared';
import { SshCollector, type SshTarget } from './collector.js';

interface Managed {
  target: SshTarget;
  collector: SshCollector;
  online: boolean;
}

/**
 * Gère les collecteurs SSH agentless à chaud : ajout / suppression à l'exécution.
 * Les secrets (mot de passe, clé privée) restent confinés ici et ne sont jamais
 * exposés par `list()`.
 */
export class SshManager {
  private readonly items = new Map<string, Managed>();
  private seq = 0;

  constructor(
    private readonly onSample: (s: MetricSample) => void,
    private readonly onStatusChange: (id: string, online: boolean) => void,
  ) {}

  /** Vue publique sans secret. */
  list(): SshHostInfo[] {
    return [...this.items.values()].map(({ target, online }) => ({
      id: target.id,
      name: target.name,
      role: target.role,
      host: target.host,
      port: target.port ?? 22,
      username: target.username,
      online,
    }));
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  /** Ajoute un hôte (id généré si absent) et démarre sa collecte. */
  add(input: Omit<SshTarget, 'id'> & { id?: string }): SshHostInfo {
    const id = input.id ?? `ssh-${++this.seq}`;
    const target: SshTarget = { ...input, id };
    const collector = new SshCollector(target, this.onSample, (online) => {
      const it = this.items.get(id);
      if (it) it.online = online;
      this.onStatusChange(id, online);
    });
    this.items.set(id, { target, collector, online: false });
    collector.start();
    return { id, name: target.name, role: target.role, host: target.host, port: target.port ?? 22, username: target.username, online: false };
  }

  remove(id: string): boolean {
    const it = this.items.get(id);
    if (!it) return false;
    it.collector.stop();
    this.items.delete(id);
    return true;
  }
}
