import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useStore, type ConnState } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';
import { LoginModal } from './LoginModal.tsx';

const CONN_LABEL: Record<ConnState, { text: string; color: string }> = {
  connecting: { text: 'connexion', color: RISK.warning.hex },
  online: { text: 'en direct', color: RISK.healthy.hex },
  reconnecting: { text: 'reconnexion', color: RISK.warning.hex },
  offline: { text: 'hors ligne', color: RISK.critical.hex },
};

/** Monogramme géométrique : un soleil levant (Hypérion, Titan de la lumière). */
function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      <circle cx="13" cy="14.5" r="6.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 21h20" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M13 2v3M5 6l1.6 1.6M21 6l-1.6 1.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function Count({ n, color, label }: { n: number; color: string; label: string }) {
  const dim = n === 0;
  return (
    <span className="flex items-center gap-1.5" style={{ opacity: dim ? 0.4 : 1 }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      <span className="tabular font-mono text-sm text-white">{n}</span>
      <span className="hidden text-xs text-muted sm:inline">{label}</span>
    </span>
  );
}

export function Header() {
  const conn = useStore((s) => s.conn);
  const hosts = useStore((s) => Object.values(s.hosts));
  const token = useStore((s) => s.token);
  const setToken = useStore((s) => s.setToken);
  const setGuideOpen = useStore((s) => s.setGuideOpen);
  const [showLogin, setShowLogin] = useState(false);

  const counts = { healthy: 0, warning: 0, critical: 0 };
  for (const h of hosts) counts[h.risk] += 1;
  const c = CONN_LABEL[conn];

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
      <div className="flex items-center gap-3">
        <span className="text-warning">
          <Mark />
        </span>
        <div className="leading-none">
          <h1 className="text-xl font-semibold tracking-tight text-white">Hyperion</h1>
          <span className="text-xs text-muted">supervision temps réel</span>
        </div>
      </div>

      <div className="flex items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <Count n={counts.critical} color={RISK.critical.hex} label="critiques" />
          <Count n={counts.warning} color={RISK.warning.hex} label="alertes" />
          <Count n={counts.healthy} color={RISK.healthy.hex} label="sains" />
        </div>

        <div className="flex items-center gap-2" aria-live="polite">
          <span className="relative flex h-2 w-2">
            {conn === 'online' && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: c.color }} />
            )}
            <span className="relative inline-flex h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
          </span>
          <span className="text-xs text-muted">{c.text}</span>
        </div>

        <button
          onClick={() => setGuideOpen(true)}
          className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted transition-colors duration-150 ease-out hover:border-white/25 hover:text-white active:scale-[0.97]"
        >
          Guide
        </button>
        <button
          onClick={() => (token ? setToken(null) : setShowLogin(true))}
          className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted transition-colors duration-150 ease-out hover:border-white/25 hover:text-white active:scale-[0.97]"
          style={token ? { color: RISK.healthy.hex } : undefined}
        >
          {token ? 'Session active' : 'Connexion'}
        </button>
      </div>

      <AnimatePresence>{showLogin && <LoginModal onClose={() => setShowLogin(false)} />}</AnimatePresence>
    </header>
  );
}
