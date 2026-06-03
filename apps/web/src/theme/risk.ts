import type { RiskLevel } from '@hyperion/shared';

/** Tokens couleur par niveau de risque — source unique pour UI + graphes. */
// Couleurs en OKLCH, alignées sur tailwind.config.js. La couleur saturée
// est réservée au danger : healthy recède, warning/critical éclatent.
export const RISK = {
  healthy: { hex: 'oklch(0.74 0.085 165)', label: 'sain', text: 'text-healthy', bg: 'bg-healthy' },
  warning: { hex: 'oklch(0.80 0.135 75)', label: 'attention', text: 'text-warning', bg: 'bg-warning' },
  critical: { hex: 'oklch(0.66 0.20 25)', label: 'critique', text: 'text-critical', bg: 'bg-critical' },
} as const satisfies Record<RiskLevel, { hex: string; label: string; text: string; bg: string }>;

/** Ordre de tri : le plus urgent en tête. */
export const RISK_WEIGHT: Record<RiskLevel, number> = {
  critical: 0,
  warning: 1,
  healthy: 2,
};
