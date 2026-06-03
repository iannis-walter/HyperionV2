import { type MetricSample } from '@hyperion/shared';

/**
 * Parsers PURS pour la collecte agentless en SSH (lecture seule).
 *
 * Le serveur lit des fichiers/commandes standards Linux sur l'hôte distant
 * (/proc/stat, /proc/meminfo, df, /proc/net/dev) ; ces fonctions transforment
 * la sortie texte en métriques. Isolées et testables sans connexion réseau.
 */

export interface CpuTimes {
  idle: number;
  total: number;
}

/** Ligne `cpu  …` de /proc/stat → temps cumulés (idle + total). */
export function parseStatCpu(content: string): CpuTimes {
  const line = content.split('\n').find((l) => /^cpu\s/.test(l));
  if (!line) return { idle: 0, total: 0 };
  const nums = line.trim().split(/\s+/).slice(1).map(Number);
  const idle = (nums[3] ?? 0) + (nums[4] ?? 0); // idle + iowait
  const total = nums.reduce((a, b) => a + (b || 0), 0);
  return { idle, total };
}

/** CPU % d'utilisation entre deux relevés de /proc/stat. */
export function cpuPercent(prev: CpuTimes, cur: CpuTimes): number {
  const dTotal = cur.total - prev.total;
  const dIdle = cur.idle - prev.idle;
  if (dTotal <= 0) return 0;
  return Math.max(0, Math.min(100, 100 * (1 - dIdle / dTotal)));
}

/** /proc/meminfo → mémoire utilisée / totale (octets). */
export function parseMeminfo(content: string): { memUsed: number; memTotal: number } {
  const kb = (key: string): number => {
    const m = content.match(new RegExp(`^${key}:\\s+(\\d+)\\s*kB`, 'm'));
    return m ? Number(m[1]) * 1024 : 0;
  };
  const memTotal = kb('MemTotal');
  const avail = kb('MemAvailable');
  return { memTotal, memUsed: Math.max(0, memTotal - avail) };
}

/** Sortie `df -kP <mount>` (ligne de données) → disque utilisé / total (octets). */
export function parseDf(content: string): { diskUsed: number; diskTotal: number } {
  const lines = content.trim().split('\n').filter(Boolean);
  const data = lines[lines.length - 1]; // dernière ligne = le système de fichiers
  const cols = data.trim().split(/\s+/);
  // Filesystem 1024-blocks Used Available Capacity Mounted-on
  const total = Number(cols[1]) * 1024;
  const used = Number(cols[2]) * 1024;
  return { diskUsed: Number.isFinite(used) ? used : 0, diskTotal: Number.isFinite(total) ? total : 0 };
}

/** /proc/net/dev → octets reçus / émis cumulés (toutes interfaces sauf lo). */
export function parseNetDev(content: string): { rx: number; tx: number } {
  let rx = 0;
  let tx = 0;
  for (const line of content.split('\n')) {
    const m = line.match(/^\s*([^:]+):\s*(.*)$/);
    if (!m) continue;
    if (m[1].trim() === 'lo') continue;
    const cols = m[2].trim().split(/\s+/).map(Number);
    rx += cols[0] || 0;
    tx += cols[8] || 0;
  }
  return { rx, tx };
}

export interface RawSnapshot {
  stat: string;
  meminfo: string;
  df: string;
  netdev: string;
}

export interface CollectorState {
  cpu: CpuTimes;
  net: { rx: number; tx: number };
  t: number;
}

/** Combine deux relevés en un MetricSample (deltas CPU/réseau entre les deux). */
export function buildSample(
  hostId: string,
  prev: CollectorState | null,
  raw: RawSnapshot,
  now: number,
): { sample: MetricSample; state: CollectorState } {
  const cpu = parseStatCpu(raw.stat);
  const net = parseNetDev(raw.netdev);
  const { memUsed, memTotal } = parseMeminfo(raw.meminfo);
  const { diskUsed, diskTotal } = parseDf(raw.df);

  let cpuPct = 0;
  let netRxBps = 0;
  let netTxBps = 0;
  if (prev) {
    cpuPct = cpuPercent(prev.cpu, cpu);
    const dt = (now - prev.t) / 1000;
    if (dt > 0) {
      netRxBps = Math.max(0, (net.rx - prev.net.rx) / dt);
      netTxBps = Math.max(0, (net.tx - prev.net.tx) / dt);
    }
  }

  const sample: MetricSample = {
    hostId,
    ts: now,
    cpu: Math.round(cpuPct * 10) / 10,
    memUsed,
    memTotal,
    diskUsed,
    diskTotal,
    netRxBps: Math.round(netRxBps),
    netTxBps: Math.round(netTxBps),
    tempC: Math.round((40 + cpuPct * 0.4) * 10) / 10, // estimée (pas de capteur via SSH)
  };
  return { sample, state: { cpu, net, t: now } };
}
