import { Client } from 'ssh2';
import type { HostRole, MetricSample } from '@hyperion/shared';
import { buildSample, type CollectorState, type RawSnapshot } from './parsers.js';

export interface SshTarget {
  id: string;
  name: string;
  role: HostRole;
  host: string;
  port?: number;
  username: string;
  password?: string;
  privateKey?: string; // contenu PEM
  mount?: string;
}

// Une seule commande, EN LECTURE SEULE, avec des marqueurs pour découper la sortie.
const MARK = { stat: '__STAT__', mem: '__MEM__', df: '__DF__', net: '__NET__' };
function command(mount: string): string {
  return [
    `echo ${MARK.stat}`,
    'cat /proc/stat',
    `echo ${MARK.mem}`,
    'cat /proc/meminfo',
    `echo ${MARK.df}`,
    `df -kP ${mount}`,
    `echo ${MARK.net}`,
    'cat /proc/net/dev',
  ].join('; ');
}

function section(out: string, start: string, end?: string): string {
  const i = out.indexOf(start);
  if (i === -1) return '';
  const from = i + start.length;
  const to = end ? out.indexOf(end, from) : out.length;
  return out.slice(from, to === -1 ? out.length : to).trim();
}

/**
 * Collecteur agentless : se connecte en SSH à un hôte distant et lit ses
 * métriques système EN LECTURE SEULE, sans rien installer ni modifier.
 * Émet un MetricSample par intervalle ; signale la perte de connexion.
 */
export class SshCollector {
  private conn: Client | null = null;
  private timer: NodeJS.Timeout | null = null;
  private state: CollectorState | null = null;
  private stopped = false;
  private busy = false;

  constructor(
    private readonly target: SshTarget,
    private readonly onSample: (s: MetricSample) => void,
    private readonly onStatus: (online: boolean) => void,
    private readonly intervalMs = 2000,
  ) {}

  start(): void {
    this.stopped = false;
    this.open();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.conn?.end();
    this.conn = null;
  }

  private open(): void {
    const conn = new Client();
    this.conn = conn;

    conn.on('ready', () => {
      this.onStatus(true);
      this.state = null; // premier tick = baseline (pas d'émission de delta)
      this.timer = setInterval(() => void this.tick(), this.intervalMs);
    });

    const onGone = () => {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.onStatus(false);
      if (!this.stopped) setTimeout(() => this.open(), 4000); // reconnexion
    };
    conn.on('error', onGone);
    conn.on('close', onGone);

    conn.connect({
      host: this.target.host,
      port: this.target.port ?? 22,
      username: this.target.username,
      password: this.target.password,
      privateKey: this.target.privateKey,
      readyTimeout: 8000,
    });
  }

  private tick(): Promise<void> {
    if (this.busy || !this.conn) return Promise.resolve();
    this.busy = true;
    return new Promise<void>((resolve) => {
      this.conn!.exec(command(this.target.mount ?? '/'), (err, stream) => {
        if (err) {
          this.busy = false;
          return resolve();
        }
        let out = '';
        stream
          .on('data', (d: Buffer) => (out += d.toString()))
          .on('close', () => {
            this.busy = false;
            this.consume(out);
            resolve();
          });
      });
    });
  }

  private consume(out: string): void {
    const raw: RawSnapshot = {
      stat: section(out, MARK.stat, MARK.mem),
      meminfo: section(out, MARK.mem, MARK.df),
      df: section(out, MARK.df, MARK.net),
      netdev: section(out, MARK.net),
    };
    const now = Date.now();
    const { sample, state } = buildSample(this.target.id, this.state, raw, now);
    this.state = state;
    // On émet dès le 2e tick (le 1er sert de baseline pour les deltas CPU/réseau).
    if (sample.memTotal > 0) this.onSample(sample);
  }
}
