import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Alert } from '@hyperion/shared';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';

interface Toast {
  id: string;
  alert: Alert;
}

/**
 * Affiche un toast transitoire à chaque *nouvelle* alerte critique.
 * Renforce la boucle proactive du storyboard (« alerte envoyée »).
 */
export function Toaster() {
  const alerts = useStore((s) => s.alerts);
  const setSelected = useStore((s) => s.setSelected);
  const seen = useRef<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    for (const a of alerts) {
      if (a.state === 'open' && a.severity === 'critical' && !seen.current.has(a.id)) {
        seen.current.add(a.id);
        setToasts((t) => [{ id: a.id, alert: a }, ...t].slice(0, 3));
        const id = a.id;
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
      }
    }
  }, [alerts]);

  return (
    <div className="fixed bottom-6 right-6 z-[60] flex w-80 flex-col gap-2">
      <AnimatePresence>
        {toasts.map(({ id, alert }) => (
          <motion.button
            key={id}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => {
              setSelected(alert.hostId);
              setToasts((t) => t.filter((x) => x.id !== id));
            }}
            className="rounded-xl border bg-panelHi p-3 text-left shadow-xl"
            style={{ borderColor: RISK.critical.hex }}
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulseRing rounded-full" style={{ backgroundColor: RISK.critical.hex }} />
              <span className="font-mono text-sm font-semibold text-white">{alert.hostId}</span>
              <span className="ml-auto text-[10px] uppercase tracking-wider text-critical">critique</span>
            </div>
            <p className="mt-1.5 text-xs leading-snug text-white/85">{alert.narrative}</p>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
