import {
  formatBytes,
  pct,
  type Alert,
  type MetricKey,
  type MetricSample,
} from '@hyperion/shared';
import type { MetricStore } from '../store/ringBuffer.js';

/**
 * Moteur de règles.
 *
 * Transforme un seuil dépassé en *diagnostic* : sévérité + cause probable + horizon
 * de saturation. C'est ce qui distingue Hyperion d'un simple « CPU 92 % ».
 *
 * Tient un registre des alertes ouvertes (clé `hostId:metric`) pour ne pas spammer,
 * et les résout automatiquement quand la métrique repasse sous le seuil de sortie.
 */

type LabelProvider = (hostId: string) => { label: string; metric: 'mem' | 'cpu' | 'disk' } | null;

interface Thresholds {
  warn: number;
  crit: number;
  /** Seuil de sortie (hystérésis) pour éviter le clignotement autour du seuil. */
  clear: number;
}

const THRESHOLDS: Record<Exclude<MetricKey, 'net'>, Thresholds> = {
  cpu: { warn: 75, crit: 90, clear: 70 },
  mem: { warn: 75, crit: 90, clear: 70 },
  disk: { warn: 80, crit: 92, clear: 78 },
  temp: { warn: 75, crit: 85, clear: 72 },
};

let alertSeq = 0;
function nextId(): string {
  alertSeq += 1;
  return `al-${alertSeq.toString(36)}-${Math.round(performance.now())}`;
}

export interface RulesResult {
  opened: Alert[];
  updated: Alert[];
  resolved: Alert[];
}

export class RulesEngine {
  private readonly open = new Map<string, Alert>();

  constructor(
    private readonly store: MetricStore,
    private readonly labelFor: LabelProvider = () => null,
  ) {}

  /** Liste des alertes actuellement ouvertes (pour le snapshot initial). */
  openAlerts(): Alert[] {
    return [...this.open.values()];
  }

  /** Acquitte une alerte ouverte (action d'opérateur authentifié). */
  acknowledge(id: string): Alert | null {
    for (const alert of this.open.values()) {
      if (alert.id === id) {
        alert.acknowledged = true;
        return alert;
      }
    }
    return null;
  }

  evaluate(samples: MetricSample[], nowMs: number): RulesResult {
    const result: RulesResult = { opened: [], updated: [], resolved: [] };
    for (const s of samples) {
      this.evalMetric(s, 'cpu', s.cpu, nowMs, result);
      this.evalMetric(s, 'mem', pct(s.memUsed, s.memTotal), nowMs, result);
      this.evalMetric(s, 'disk', pct(s.diskUsed, s.diskTotal), nowMs, result);
      this.evalMetric(s, 'temp', s.tempC, nowMs, result);
    }
    return result;
  }

  private evalMetric(
    s: MetricSample,
    metric: Exclude<MetricKey, 'net'>,
    value: number,
    nowMs: number,
    result: RulesResult,
  ): void {
    const key = `${s.hostId}:${metric}`;
    const th = THRESHOLDS[metric];
    const existing = this.open.get(key);

    const severity = value >= th.crit ? 'critical' : value >= th.warn ? 'warning' : null;

    if (severity) {
      const narrative = this.narrate(s, metric, value, nowMs);
      const eta = metric === 'mem' || metric === 'disk' ? this.etaSaturation(s, metric, nowMs) : undefined;
      if (!existing) {
        const alert: Alert = {
          id: nextId(),
          hostId: s.hostId,
          metric,
          severity,
          narrative,
          etaSaturation: eta,
          openedAt: nowMs,
          state: 'open',
        };
        this.open.set(key, alert);
        result.opened.push(alert);
      } else if (existing.severity !== severity || existing.narrative !== narrative) {
        existing.severity = severity;
        existing.narrative = narrative;
        existing.etaSaturation = eta;
        result.updated.push(existing);
      }
    } else if (existing && value < th.clear) {
      existing.state = 'resolved';
      existing.resolvedAt = nowMs;
      this.open.delete(key);
      result.resolved.push(existing);
    }
  }

  /** Pente d'utilisation (octets/s) sur la fenêtre récente, pour mem/disk. */
  private rateBytesPerSec(hostId: string, field: 'memUsed' | 'diskUsed'): number {
    const hist = this.store.history(hostId);
    if (hist.length < 2) return 0;
    const window = hist.slice(-15); // ~15 dernières secondes
    const first = window[0];
    const last = window[window.length - 1];
    const dt = (last.ts - first.ts) / 1000;
    if (dt <= 0) return 0;
    return (last[field] - first[field]) / dt;
  }

  private etaSaturation(s: MetricSample, metric: 'mem' | 'disk', nowMs: number): number | undefined {
    const field = metric === 'mem' ? 'memUsed' : 'diskUsed';
    const used = metric === 'mem' ? s.memUsed : s.diskUsed;
    const total = metric === 'mem' ? s.memTotal : s.diskTotal;
    const rate = this.rateBytesPerSec(s.hostId, field);
    if (rate <= 0) return undefined;
    const remaining = total - used;
    const seconds = remaining / rate;
    if (seconds <= 0 || seconds > 3600) return undefined; // ignore les horizons absurdes
    return nowMs + seconds * 1000;
  }

  private narrate(s: MetricSample, metric: Exclude<MetricKey, 'net'>, value: number, nowMs: number): string {
    const incident = this.labelFor(s.hostId);
    switch (metric) {
      case 'mem': {
        const ratePerMin = (this.rateBytesPerSec(s.hostId, 'memUsed') * 60) / s.memTotal * 100;
        const cause = incident?.metric === 'mem' ? `Le job \`${incident.label}\`` : 'Un process';
        const eta = this.etaSaturation(s, 'mem', nowMs);
        const etaTxt = eta ? ` Saturation estimée dans ~${Math.max(1, Math.round((eta - nowMs) / 60000))} min.` : '';
        const trend = ratePerMin > 1 ? ` (+${ratePerMin.toFixed(0)} %/min)` : '';
        return `Fuite mémoire probable. ${cause} consomme ${formatBytes(s.memUsed)}${trend}.${etaTxt}`;
      }
      case 'cpu': {
        const cause = incident?.metric === 'cpu' ? ` (\`${incident.label}\`)` : '';
        return `CPU à ${value.toFixed(0)} %${cause} — charge soutenue, risque de latence applicative.`;
      }
      case 'disk': {
        const eta = this.etaSaturation(s, 'disk', nowMs);
        const etaTxt = eta ? ` Disque plein estimé dans ~${Math.round((eta - nowMs) / 60000)} min.` : '';
        return `Disque à ${value.toFixed(0)} %.${etaTxt} Pensez à purger les logs/artefacts.`;
      }
      case 'temp':
        return `Température ${s.tempC} °C — ventilation ou charge anormale, surveiller le matériel.`;
    }
  }
}
