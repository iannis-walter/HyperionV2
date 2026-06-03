import {
  DISK_TOTAL_DEFAULT,
  MEM_TOTAL_DEFAULT,
  type Host,
  type HostRole,
  type MetricSample,
} from '@hyperion/shared';
import { clamp, mulberry32, noise } from './rng.js';

/**
 * Simulateur d'incidents.
 *
 * Génère, pour un parc d'hôtes, un échantillon de métriques par seconde, avec :
 *  - une baseline propre à chaque rôle (un cache n'a pas le profil d'une db) ;
 *  - du bruit réaliste pour que rien ne paraisse figé ;
 *  - des incidents scénarisés et déterministes (seed fixe) qui montent puis se résorbent.
 *
 * Le scénario par défaut reproduit le storyboard : `web-03` subit une fuite mémoire
 * qui démarre à T+8 s, sature vers T+60 s, puis chute à T+66 s.
 */

interface HostSpec {
  id: string;
  name: string;
  role: HostRole;
  baseCpu: number;
  baseMemFrac: number; // fraction de la RAM utilisée au repos
  baseDiskFrac: number;
  baseTemp: number;
}

const SPECS: HostSpec[] = [
  { id: 'web-01', name: 'web-01', role: 'web', baseCpu: 22, baseMemFrac: 0.35, baseDiskFrac: 0.41, baseTemp: 48 },
  { id: 'web-03', name: 'web-03', role: 'web', baseCpu: 28, baseMemFrac: 0.40, baseDiskFrac: 0.52, baseTemp: 50 },
  { id: 'db-01', name: 'db-01', role: 'db', baseCpu: 38, baseMemFrac: 0.55, baseDiskFrac: 0.68, baseTemp: 55 },
  { id: 'cache-01', name: 'cache-01', role: 'cache', baseCpu: 14, baseMemFrac: 0.62, baseDiskFrac: 0.20, baseTemp: 44 },
  { id: 'worker-02', name: 'worker-02', role: 'worker', baseCpu: 46, baseMemFrac: 0.48, baseDiskFrac: 0.37, baseTemp: 58 },
  { id: 'edge-01', name: 'edge-01', role: 'edge', baseCpu: 18, baseMemFrac: 0.30, baseDiskFrac: 0.25, baseTemp: 46 },
];

interface Incident {
  hostId: string;
  metric: 'mem' | 'cpu' | 'disk';
  startS: number; // début (s après le lancement)
  riseS: number; // durée de montée
  holdS: number; // plateau au sommet
  fallS: number; // durée de résorption
  peakFrac: number; // valeur de pointe (fraction ou % selon métrique)
  label: string; // cause probable, injectée dans la narrative
  periodS?: number; // si défini, l'incident se rejoue en boucle → démo vivante en continu
}

/**
 * Trois incidents échelonnés et périodiques, pour une démo qui reste vivante :
 *  - web-03   : fuite mémoire (job de backup) — la vedette du storyboard ;
 *  - worker-02: pic CPU (batch de redimensionnement d'images) ;
 *  - db-01    : saturation disque (archivage WAL).
 * Décalés dans le temps → l'œil voit une *cascade*, et la période les rejoue.
 */
const DEFAULT_INCIDENTS: Incident[] = [
  {
    hostId: 'web-03',
    metric: 'mem',
    startS: 8,
    riseS: 52,
    holdS: 6,
    fallS: 8,
    peakFrac: 0.97,
    label: 'nightly-backup',
    periodS: 150,
  },
  {
    hostId: 'worker-02',
    metric: 'cpu',
    startS: 24,
    riseS: 22,
    holdS: 10,
    fallS: 12,
    peakFrac: 0.97,
    label: 'image-resize-batch',
    periodS: 150,
  },
  {
    hostId: 'db-01',
    metric: 'disk',
    startS: 40,
    riseS: 46,
    holdS: 12,
    fallS: 8,
    peakFrac: 0.95,
    label: 'wal-archive',
    periodS: 150,
  },
];

/** Coupure d'un hôte : il disparaît du flux → le serveur le détecte `offline`. */
interface Outage {
  hostId: string;
  startS: number;
  durationS: number;
  periodS?: number;
}

const DEFAULT_OUTAGES: Outage[] = [
  { hostId: 'edge-01', startS: 70, durationS: 16, periodS: 150 },
];

function isInOutage(o: Outage, elapsedS: number): boolean {
  let t = elapsedS - o.startS;
  if (t < 0) return false;
  if (o.periodS) t = t % o.periodS;
  return t < o.durationS;
}

/** Profil d'incident : 0 au repos, monte vers 1 au pic, redescend. Rejoué si `periodS`. */
function incidentEnvelope(inc: Incident, elapsedS: number): number {
  let t = elapsedS - inc.startS;
  if (t <= 0) return 0;
  if (inc.periodS) t = t % inc.periodS; // boucle
  if (t < inc.riseS) return t / inc.riseS; // montée linéaire
  if (t < inc.riseS + inc.holdS) return 1; // plateau
  const fallT = t - inc.riseS - inc.holdS;
  if (fallT < inc.fallS) return 1 - fallT / inc.fallS; // résorption
  return 0;
}

export class Simulator {
  private readonly rand: () => number;
  private readonly startMs: number;
  private readonly memTotal = MEM_TOTAL_DEFAULT;
  private readonly diskTotal = DISK_TOTAL_DEFAULT;

  constructor(
    private readonly incidents: Incident[] = DEFAULT_INCIDENTS,
    seed = 0x48595045, // "HYPE"
    nowMs = Date.now(),
    private readonly outages: Outage[] = DEFAULT_OUTAGES,
  ) {
    this.rand = mulberry32(seed);
    this.startMs = nowMs;
  }

  /** Un hôte est-il en coupure à cet instant ? (absent du flux → détecté offline) */
  isOffline(hostId: string, nowMs: number): boolean {
    const elapsedS = (nowMs - this.startMs) / 1000;
    return this.outages.some((o) => o.hostId === hostId && isInOutage(o, elapsedS));
  }

  hosts(): Host[] {
    return SPECS.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      status: 'online' as const,
      risk: 'healthy' as const,
      last: null,
    }));
  }

  /** Détails d'un incident actif sur un hôte au temps courant (pour enrichir les alertes). */
  activeIncident(hostId: string, nowMs: number): { label: string; metric: Incident['metric'] } | null {
    const elapsedS = (nowMs - this.startMs) / 1000;
    for (const inc of this.incidents) {
      if (inc.hostId !== hostId) continue;
      if (incidentEnvelope(inc, elapsedS) > 0.05) return { label: inc.label, metric: inc.metric };
    }
    return null;
  }

  /** Échantillon des hôtes en ligne à `nowMs` (les hôtes en coupure sont omis). */
  sample(nowMs: number): MetricSample[] {
    const elapsedS = (nowMs - this.startMs) / 1000;
    return SPECS.filter((s) => !this.isOffline(s.id, nowMs)).map((s) => this.sampleHost(s, elapsedS, nowMs));
  }

  private sampleHost(s: HostSpec, elapsedS: number, nowMs: number): MetricSample {
    let cpu = s.baseCpu + noise(this.rand, 6);
    let memFrac = s.baseMemFrac + noise(this.rand, 0.02);
    let diskFrac = s.baseDiskFrac + noise(this.rand, 0.004);
    let temp = s.baseTemp + noise(this.rand, 2);

    for (const inc of this.incidents) {
      if (inc.hostId !== s.id) continue;
      const env = incidentEnvelope(inc, elapsedS);
      if (env <= 0) continue;
      if (inc.metric === 'mem') {
        memFrac = s.baseMemFrac + (inc.peakFrac - s.baseMemFrac) * env;
        temp += 10 * env; // la pression mémoire chauffe un peu
      } else if (inc.metric === 'cpu') {
        cpu = s.baseCpu + (inc.peakFrac * 100 - s.baseCpu) * env;
        temp += 14 * env;
      } else if (inc.metric === 'disk') {
        diskFrac = s.baseDiskFrac + (inc.peakFrac - s.baseDiskFrac) * env;
      }
    }

    cpu = clamp(cpu, 1, 100);
    memFrac = clamp(memFrac, 0.05, 0.995);
    diskFrac = clamp(diskFrac, 0.05, 0.995);
    temp = clamp(temp, 30, 95);

    // Réseau : corrélé au CPU + bruit, en octets/s.
    const netRxBps = clamp(cpu * 90_000 + noise(this.rand, 400_000), 0, 200_000_000);
    const netTxBps = clamp(cpu * 60_000 + noise(this.rand, 300_000), 0, 200_000_000);

    return {
      hostId: s.id,
      ts: nowMs,
      cpu,
      memUsed: Math.round(memFrac * this.memTotal),
      memTotal: this.memTotal,
      diskUsed: Math.round(diskFrac * this.diskTotal),
      diskTotal: this.diskTotal,
      netRxBps: Math.round(netRxBps),
      netTxBps: Math.round(netTxBps),
      tempC: Math.round(temp * 10) / 10,
    };
  }
}
