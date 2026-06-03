import { AnimatePresence, motion } from 'framer-motion';
import type { Alert } from '@hyperion/shared';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';

function severityColor(a: Alert): string {
  if (a.state === 'resolved') return RISK.healthy.hex;
  return a.severity === 'critical' ? RISK.critical.hex : RISK.warning.hex;
}

function AlertCard({ alert }: { alert: Alert }) {
  const setSelected = useStore((s) => s.setSelected);
  const color = severityColor(alert);
  const resolved = alert.state === 'resolved';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-xl border bg-panelHi p-3"
      style={{ borderColor: `${color}55` }}
    >
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="font-mono text-sm font-semibold text-white">{alert.hostId}</span>
        <span
          className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider"
          style={{ color, backgroundColor: `${color}1f` }}
        >
          {resolved ? 'résolu' : alert.severity === 'critical' ? 'critique' : 'attention'}
        </span>
      </div>

      <p className="mt-2 text-sm leading-snug text-white/90">{alert.narrative}</p>

      {!resolved && (
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={() => setSelected(alert.hostId)}
            className="rounded-lg border border-line px-2.5 py-1 text-xs text-white/80 hover:bg-white/5"
          >
            Surveiller
          </button>
          <button
            disabled
            title="Lecture seule au MVP (choix de sécurité)"
            className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted/60 cursor-not-allowed"
          >
            Tuer le process
          </button>
          <span className="ml-auto text-[10px] uppercase tracking-wider text-muted">lecture seule</span>
        </div>
      )}
    </motion.div>
  );
}

export function AlertFeed() {
  const alerts = useStore((s) => s.alerts);
  const visible = alerts.filter((a) => a.state !== 'archived').slice(0, 12);

  return (
    <aside className="flex w-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Alertes</h2>
        <span className="font-mono text-xs text-muted">{visible.filter((a) => a.state === 'open').length} ouvertes</span>
      </div>

      {visible.length === 0 && (
        <div className="rounded-xl border border-line bg-panel p-4 text-sm text-muted">
          Aucune alerte. Tous les systèmes sont sains. 🌿
        </div>
      )}

      <AnimatePresence>
        {visible.map((a) => (
          <AlertCard key={a.id} alert={a} />
        ))}
      </AnimatePresence>
    </aside>
  );
}
