import type { RiskLevel } from '@hyperion/shared';

/** Tokens couleur par niveau de risque — source unique pour UI + graphes. */
export const RISK = {
  healthy: { hex: '#34d399', label: 'sain', text: 'text-healthy', bg: 'bg-healthy' },
  warning: { hex: '#fbbf24', label: 'attention', text: 'text-warning', bg: 'bg-warning' },
  critical: { hex: '#f43f5e', label: 'critique', text: 'text-critical', bg: 'bg-critical' },
} as const satisfies Record<RiskLevel, { hex: string; label: string; text: string; bg: string }>;

/** Ordre de tri : le plus urgent en tête. */
export const RISK_WEIGHT: Record<RiskLevel, number> = {
  critical: 0,
  warning: 1,
  healthy: 2,
};
