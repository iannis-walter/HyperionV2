import { AnimatePresence, motion } from 'framer-motion';
import type { Alert } from '@hyperion/shared';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';
import { apiUrl } from '../lib/api.ts';

function severityColor(a: Alert): string {
  if (a.state === 'resolved') return RISK.healthy.hex;
  return a.severity === 'critical' ? RISK.critical.hex : RISK.warning.hex;
}

function AlertCard({ alert }: { alert: Alert }) {
  const setSelected = useStore((s) => s.setSelected);
  const token = useStore((s) => s.token);
  const setToken = useStore((s) => s.setToken);
  const color = severityColor(alert);
  const resolved = alert.state === 'resolved';

  async function acknowledge() {
    const res = await fetch(apiUrl(`/api/alerts/${alert.id}/ack`), {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    if (res.status === 401) setToken(null); // jeton expiré → on redemande la connexion
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-xl border bg-panelHi p-3"
      style={{ borderColor: `color-mix(in oklab, ${color} 34%, transparent)` }}
    >
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="font-mono text-sm font-semibold text-white">{alert.hostId}</span>
        <span
          className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider"
          style={{ color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}
        >
          {resolved ? 'résolu' : alert.severity === 'critical' ? 'critique' : 'attention'}
        </span>
      </div>

      <p className="mt-2 text-sm leading-snug text-white/90">{alert.narrative}</p>

      {!resolved && (
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={() => setSelected(alert.hostId)}
            className="rounded-lg border border-line px-2.5 py-1 text-xs text-white/80 transition-colors duration-150 ease-out hover:border-white/20 hover:bg-white/5 active:scale-[0.97]"
          >
            Surveiller
          </button>
          {alert.acknowledged ? (
            <span className="px-1 text-xs" style={{ color: RISK.healthy.hex }}>
              acquittée
            </span>
          ) : token ? (
            <button
              onClick={acknowledge}
              className="rounded-lg border border-line px-2.5 py-1 text-xs text-white/80 transition-colors duration-150 ease-out hover:border-white/20 hover:bg-white/5 active:scale-[0.97]"
            >
              Acquitter
            </button>
          ) : (
            <button
              disabled
              title="Connectez-vous (mot de passe + 2FA) pour acquitter"
              className="cursor-not-allowed rounded-lg border border-line px-2.5 py-1 text-xs text-muted/60"
            >
              Acquitter
            </button>
          )}
          <button
            disabled
            title="Action destructive : laissée en roadmap (nécessite un agent de contrôle et une exécution sécurisée)"
            className="ml-auto cursor-not-allowed text-[10px] uppercase tracking-[0.08em] text-muted/40"
          >
            kill · roadmap
          </button>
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
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Alertes</h2>
        <span className="tabular font-mono text-xs text-muted">{visible.filter((a) => a.state === 'open').length} ouvertes</span>
      </div>

      {visible.length === 0 && (
        <div className="rounded-xl border border-line bg-panel p-4 text-sm text-muted">
          Aucune alerte ouverte. Le parc est calme.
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
