/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Charcoal tinté chaud (OKLCH) — pas le bleu-observabilité réflexe.
        // Le neutre est volontairement désaturé ; la couleur est réservée au danger.
        bg: 'oklch(0.165 0.008 50)',
        panel: 'oklch(0.205 0.008 50)',
        panelHi: 'oklch(0.245 0.009 50)',
        line: 'oklch(0.30 0.008 50)',
        // Risque : healthy recède (basse chroma), warning/critical éclatent.
        healthy: 'oklch(0.74 0.085 165)',
        warning: 'oklch(0.80 0.135 75)',
        critical: 'oklch(0.66 0.20 25)',
        muted: 'oklch(0.66 0.012 60)',
      },
      fontFamily: {
        sans: ['Geist', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'monospace'],
      },
      transitionTimingFunction: {
        // Courbes fortes (emil) — les easings CSS natifs manquent de punch.
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
      },
      keyframes: {
        pulseRing: {
          '0%, 100%': { boxShadow: '0 0 0 0 oklch(0.66 0.20 25 / 0.4)' },
          '50%': { boxShadow: '0 0 0 7px oklch(0.66 0.20 25 / 0)' },
        },
        riseIn: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        pulseRing: 'pulseRing 1.8s cubic-bezier(0.23, 1, 0.32, 1) infinite',
        riseIn: 'riseIn 360ms cubic-bezier(0.23, 1, 0.32, 1) both',
      },
    },
  },
  plugins: [],
};
