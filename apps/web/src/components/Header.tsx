import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useStore, type ConnState } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';
import { LoginModal } from './LoginModal.tsx';

const CONN_LABEL: Record<ConnState, { text: string; color: string }> = {
  connecting: { text: 'connexion…', color: RISK.warning.hex },
  online: { text: 'en direct', color: RISK.healthy.hex },
  reconnecting: { text: 'reconnexion…', color: RISK.warning.hex },
  offline: { text: 'hors ligne', color: RISK.critical.hex },
};

export function Header() {
  const conn = useStore((s) => s.conn);
  const hosts = useStore((s) => Object.values(s.hosts));
  const token = useStore((s) => s.token);
  const setToken = useStore((s) => s.setToken);
  const [showLogin, setShowLogin] = useState(false);

  const counts = { healthy: 0, warning: 0, critical: 0 };
  for (const h of hosts) counts[h.risk] += 1;
  const c = CONN_LABEL[conn];

  return (
    <header className="flex items-center justify-between border-b border-line pb-5">
      <div className="flex items-baseline gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-white">🌅 Hyperion</h1>
        <span className="hidden text-sm text-muted sm:inline">supervision temps réel</span>
      </div>

      <div className="flex items-center gap-5 text-sm">
        <div className="flex items-center gap-3 font-mono">
          <span style={{ color: RISK.healthy.hex }}>{counts.healthy} sains</span>
          <span style={{ color: RISK.warning.hex }}>{counts.warning} ⚠</span>
          <span style={{ color: RISK.critical.hex }}>{counts.critical} ●</span>
        </div>
        <div className="flex items-center gap-2" aria-live="polite">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className="absolute inline-flex h-full w-full rounded-full opacity-75"
              style={{ backgroundColor: c.color, animation: conn === 'online' ? 'ping 1.5s cubic-bezier(0,0,0.2,1) infinite' : undefined }}
            />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
          </span>
          <span className="text-muted">{c.text}</span>
        </div>

        {token ? (
          <button
            onClick={() => setToken(null)}
            title="Se déconnecter"
            className="rounded-lg border border-line px-2.5 py-1 text-xs text-healthy hover:bg-white/5"
          >
            🔓 connecté
          </button>
        ) : (
          <button
            onClick={() => setShowLogin(true)}
            className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:bg-white/5 hover:text-white"
          >
            🔒 connexion
          </button>
        )}
      </div>

      <AnimatePresence>{showLogin && <LoginModal onClose={() => setShowLogin(false)} />}</AnimatePresence>
    </header>
  );
}
