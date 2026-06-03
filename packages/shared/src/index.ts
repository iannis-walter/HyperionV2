/**
 * Contrat de données partagé entre le serveur et le web.
 * Source de vérité unique : un changement ici casse la compilation des deux côtés.
 */

export type HostId = string;

export type HostRole = 'web' | 'db' | 'cache' | 'worker' | 'edge';

export type RiskLevel = 'healthy' | 'warning' | 'critical';

export type MetricKey = 'cpu' | 'mem' | 'disk' | 'net' | 'temp';

export interface MetricSample {
  hostId: HostId;
  ts: number; // epoch ms
  cpu: number; // 0..100 (%)
  memUsed: number; // octets
  memTotal: number; // octets
  diskUsed: number; // octets
  diskTotal: number; // octets
  netRxBps: number; // octets/s
  netTxBps: number; // octets/s
  tempC: number; // °C
}

export interface Host {
  id: HostId;
  name: string;
  role: HostRole;
  status: 'online' | 'offline';
  risk: RiskLevel;
  last: MetricSample | null;
}

export interface Alert {
  id: string;
  hostId: HostId;
  metric: MetricKey;
  severity: 'warning' | 'critical';
  /** Le cœur du produit : un diagnostic en clair, pas un seuil brut. */
  narrative: string;
  /** Horizon de saturation estimé (epoch ms), si applicable. */
  etaSaturation?: number;
  openedAt: number;
  resolvedAt?: number;
  state: 'open' | 'resolved' | 'archived';
  /** Acquittée par un opérateur authentifié (action sûre, gâtée derrière l'auth). */
  acknowledged?: boolean;
}

/** Messages poussés du serveur vers le client, discriminés par `type`. */
export type ServerMessage =
  | { type: 'snapshot'; hosts: Host[]; alerts: Alert[] }
  | { type: 'metrics'; samples: MetricSample[] }
  | { type: 'alert'; alert: Alert }
  | { type: 'host_status'; hostId: HostId; status: 'online' | 'offline' };

/** Tâche récurrente du scheduler interne (actions SÛRES uniquement). */
export type TaskType = 'snapshot' | 'digest' | 'purge';

export interface ScheduledTask {
  id: string;
  name: string;
  cron: string;
  type: TaskType;
  enabled: boolean;
  lastRunAt?: number;
  lastRunSummary?: string;
}

/** Hôte supervisé en SSH (agentless) — vue publique, SANS secret. */
export interface SshHostInfo {
  id: string;
  name: string;
  role: HostRole;
  host: string;
  port: number;
  username: string;
  online: boolean;
}

/** Messages du dashboard vers le serveur (réservé aux évolutions : config de règles, actions). */
export type ClientMessage = { type: 'ping' };

/** Messages d'un agent (vrai ou simulé) vers le serveur, sur le canal d'ingestion `/ingest`. */
export type AgentMessage =
  | { type: 'register'; host: { id: HostId; name: string; role: HostRole } }
  | { type: 'sample'; sample: MetricSample };

// ── Helpers partagés ────────────────────────────────────────────────────────

export const MEM_TOTAL_DEFAULT = 16 * 1024 ** 3; // 16 Gio
export const DISK_TOTAL_DEFAULT = 512 * 1024 ** 3; // 512 Gio

export function pct(used: number, total: number): number {
  if (total <= 0) return 0;
  return (used / total) * 100;
}

/** Niveau de risque dérivé d'un échantillon — calculé, jamais stocké séparément. */
export function riskFromSample(s: MetricSample): RiskLevel {
  const mem = pct(s.memUsed, s.memTotal);
  const disk = pct(s.diskUsed, s.diskTotal);
  const worst = Math.max(s.cpu, mem, disk);
  if (worst >= 90 || s.tempC >= 85) return 'critical';
  if (worst >= 75 || s.tempC >= 75) return 'warning';
  return 'healthy';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  const units = ['Kio', 'Mio', 'Gio', 'Tio'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}
