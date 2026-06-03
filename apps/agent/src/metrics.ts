import os from 'node:os';
import { readFile, statfs } from 'node:fs/promises';
import type { MetricSample } from '@hyperion/shared';

/**
 * Collecteur de métriques système RÉELLES de la machine hôte.
 *
 * - CPU  : dérivé du delta des temps cumulés de os.cpus() entre deux relevés.
 * - Mém  : os.totalmem() / os.freemem().
 * - Disque : fs.statfs() sur le point de montage donné.
 * - Réseau : delta de /proc/net/dev (Linux). Ailleurs (macOS), 0 — non collecté.
 * - Temp  : pas de capteur portable → estimée depuis la charge CPU (documenté).
 */
export class MetricsCollector {
  private prevCpu = cpuTimes();
  private prevNet: { rx: number; tx: number; t: number } | null = null;

  constructor(
    private readonly hostId: string,
    private readonly mountPath = '/',
  ) {}

  async sample(): Promise<MetricSample> {
    const now = Date.now();

    // CPU % via delta des temps cumulés.
    const cur = cpuTimes();
    const dTotal = cur.total - this.prevCpu.total;
    const dIdle = cur.idle - this.prevCpu.idle;
    this.prevCpu = cur;
    const cpu = dTotal > 0 ? clamp(100 * (1 - dIdle / dTotal), 0, 100) : 0;

    // Mémoire.
    const memTotal = os.totalmem();
    const memUsed = memTotal - os.freemem();

    // Disque.
    let diskUsed = 0;
    let diskTotal = 0;
    try {
      const fs = await statfs(this.mountPath);
      diskTotal = fs.blocks * fs.bsize;
      diskUsed = (fs.blocks - fs.bfree) * fs.bsize;
    } catch {
      /* statfs indisponible : on laisse 0 */
    }

    // Réseau (Linux uniquement).
    const net = await readNetBytes();
    let netRxBps = 0;
    let netTxBps = 0;
    if (net) {
      if (this.prevNet) {
        const dt = (now - this.prevNet.t) / 1000;
        if (dt > 0) {
          netRxBps = Math.max(0, (net.rx - this.prevNet.rx) / dt);
          netTxBps = Math.max(0, (net.tx - this.prevNet.tx) / dt);
        }
      }
      this.prevNet = { ...net, t: now };
    }

    // Température : estimation (pas de capteur portable en Node).
    const tempC = Math.round((40 + cpu * 0.4) * 10) / 10;

    return {
      hostId: this.hostId,
      ts: now,
      cpu: Math.round(cpu * 10) / 10,
      memUsed,
      memTotal,
      diskUsed,
      diskTotal,
      netRxBps: Math.round(netRxBps),
      netTxBps: Math.round(netTxBps),
      tempC,
    };
  }
}

function cpuTimes(): { idle: number; total: number } {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    for (const t of Object.values(cpu.times)) total += t;
    idle += cpu.times.idle;
  }
  return { idle, total };
}

async function readNetBytes(): Promise<{ rx: number; tx: number } | null> {
  if (process.platform !== 'linux') return null;
  try {
    const content = await readFile('/proc/net/dev', 'utf8');
    let rx = 0;
    let tx = 0;
    for (const line of content.split('\n')) {
      const m = line.match(/^\s*([^:]+):\s*(.*)$/);
      if (!m) continue;
      const iface = m[1].trim();
      if (iface === 'lo') continue;
      const cols = m[2].trim().split(/\s+/).map(Number);
      rx += cols[0] || 0; // octets reçus
      tx += cols[8] || 0; // octets émis
    }
    return { rx, tx };
  } catch {
    return null;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
