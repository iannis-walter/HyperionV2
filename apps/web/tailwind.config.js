/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0b0f',
        panel: '#12141c',
        panelHi: '#1a1d28',
        line: '#262a38',
        healthy: '#34d399',
        warning: '#fbbf24',
        critical: '#f43f5e',
        muted: '#7c8499',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        pulseRing: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(244,63,94,0.45)' },
          '50%': { boxShadow: '0 0 0 8px rgba(244,63,94,0)' },
        },
      },
      animation: {
        pulseRing: 'pulseRing 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
