import { pct, type MetricSample } from '@hyperion/shared';

/**
 * Prévision de saturation par régression linéaire (moindres carrés) sur
 * l'historique récent. Honnête : un vrai modèle ajusté, pas un buzzword —
 * on ajuste y = a + b·t sur l'usage et on projette l'atteinte de la capacité.
 */
export interface Forecast {
  metric: 'mem' | 'disk';
  usedPct: number;
  /** Pente en % de la capacité par minute (positif = se remplit). */
  slopePctPerMin: number;
  /** Coefficient de détermination R² (qualité de l'ajustement, 0..1). */
  r2: number;
  /** Horizon de saturation estimé (epoch ms), ou null si stable/décroissant. */
  etaSaturation: number | null;
}

const WINDOW = 60; // ~1 min de points à 1 Hz

export function forecast(history: MetricSample[], metric: 'mem' | 'disk', now: number): Forecast | null {
  if (history.length < 5) return null;
  const usedField = metric === 'mem' ? 'memUsed' : 'diskUsed';
  const totalField = metric === 'mem' ? 'memTotal' : 'diskTotal';

  const window = history.slice(-WINDOW);
  const total = window[window.length - 1][totalField];
  const lastUsed = window[window.length - 1][usedField];

  // Régression sur (t en secondes depuis le 1er point, usage en octets).
  const t0 = window[0].ts;
  const xs = window.map((s) => (s.ts - t0) / 1000);
  const ys = window.map((s) => s[usedField]);
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  const slope = sxx > 0 ? sxy / sxx : 0; // octets / s
  const r2 = sxx > 0 && syy > 0 ? (sxy * sxy) / (sxx * syy) : 0;

  let etaSaturation: number | null = null;
  if (slope > 0) {
    const seconds = (total - lastUsed) / slope;
    if (seconds > 0 && seconds < 24 * 3600) etaSaturation = now + seconds * 1000;
  }

  return {
    metric,
    usedPct: pct(lastUsed, total),
    slopePctPerMin: (slope * 60) / total * 100,
    r2,
    etaSaturation,
  };
}
