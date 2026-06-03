import type { MetricSample } from '@hyperion/shared';

/**
 * Ring buffer par hôte : fenêtre glissante bornée en nombre de points.
 * Pas de base externe au MVP — la simplicité d'install est un argument produit.
 */
export class MetricStore {
  private readonly buffers = new Map<string, MetricSample[]>();

  constructor(private readonly capacity: number) {}

  push(sample: MetricSample): void {
    let buf = this.buffers.get(sample.hostId);
    if (!buf) {
      buf = [];
      this.buffers.set(sample.hostId, buf);
    }
    buf.push(sample);
    if (buf.length > this.capacity) buf.shift();
  }

  /** Historique d'un hôte, éventuellement downsamplé à `maxPoints` (agrégation par bucket). */
  history(hostId: string, maxPoints?: number): MetricSample[] {
    const buf = this.buffers.get(hostId) ?? [];
    if (!maxPoints || buf.length <= maxPoints) return buf.slice();
    return downsample(buf, maxPoints);
  }

  last(hostId: string): MetricSample | null {
    const buf = this.buffers.get(hostId);
    return buf && buf.length ? buf[buf.length - 1] : null;
  }
}

/**
 * Downsampling par buckets : conserve le pic (max CPU/mem) de chaque tranche pour
 * ne pas gommer les incidents en réduisant le nombre de points.
 */
function downsample(samples: MetricSample[], maxPoints: number): MetricSample[] {
  const bucketSize = Math.ceil(samples.length / maxPoints);
  const out: MetricSample[] = [];
  for (let i = 0; i < samples.length; i += bucketSize) {
    const slice = samples.slice(i, i + bucketSize);
    // On garde l'échantillon dont le CPU est le plus élevé du bucket (préserve les pics).
    let peak = slice[0];
    for (const s of slice) if (s.cpu > peak.cpu) peak = s;
    out.push(peak);
  }
  return out;
}
