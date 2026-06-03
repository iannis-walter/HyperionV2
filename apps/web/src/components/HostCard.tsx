import { motion } from 'framer-motion';
import { formatBytes, pct, type Host, type MetricSample } from '@hyperion/shared';
import { RISK } from '../theme/risk.ts';
import { LiveChart } from './LiveChart.tsx';

interface HostCardProps {
  host: Host;
  series: MetricSample[];
  selected: boolean;
  onSelect: () => void;
}

// Ligne neutre quand tout va bien : visible mais désaturée. La couleur
// saturée reste réservée au danger.
const QUIET_LINE = 'oklch(0.64 0.025 60)';

function Metric({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] uppercase tracking-[0.08em] text-muted">{label}</span>
      <span className={`tabular font-mono text-sm ${danger ? 'text-critical' : 'text-white'}`}>{value}</span>
    </div>
  );
}

export function HostCard({ host, series, selected, onSelect }: HostCardProps) {
  const risk = RISK[host.risk];
  const last = host.last;
  const offline = host.status === 'offline';
  const atRisk = host.risk !== 'healthy';

  const memPct = last ? pct(last.memUsed, last.memTotal) : 0;
  const diskPct = last ? pct(last.diskUsed, last.diskTotal) : 0;

  // Le graphe suit la métrique la plus chargée (CPU vs mémoire).
  const showMem = memPct > (last?.cpu ?? 0);
  const x = series.map((s) => s.ts / 1000);
  const y = series.map((s) => (showMem ? pct(s.memUsed, s.memTotal) : s.cpu));
  const lineColor = atRisk ? risk.hex : QUIET_LINE;

  return (
    <motion.button
      onClick={onSelect}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: offline ? 0.5 : atRisk ? 1 : 0.9, y: 0 }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
      transition={{
        opacity: { duration: 0.35, ease: [0.23, 1, 0.32, 1] },
        default: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
      }}
      className={`relative overflow-hidden rounded-2xl border p-4 text-left transition-colors duration-200 ease-out
        ${selected ? 'border-white/30 bg-panelHi' : 'border-line bg-panel hover:border-white/15 hover:bg-panelHi'}
        ${host.risk === 'critical' ? 'animate-pulseRing' : ''}`}
      style={atRisk ? { borderColor: risk.hex, backgroundColor: `color-mix(in oklab, ${risk.hex} 7%, transparent)` } : undefined}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: risk.hex }} />
          <div>
            <div className="font-medium text-white">{host.name}</div>
            <div className="text-[11px] uppercase tracking-[0.1em] text-muted">{host.role}</div>
          </div>
        </div>
        {atRisk || offline ? (
          <span
            className="rounded-md px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em]"
            style={{ color: offline ? undefined : risk.hex, backgroundColor: offline ? undefined : `color-mix(in oklab, ${risk.hex} 14%, transparent)` }}
          >
            {offline ? 'hors ligne' : risk.label}
          </span>
        ) : (
          <span className="text-[10px] uppercase tracking-[0.08em] text-muted">sain</span>
        )}
      </div>

      <div className="mt-4">
        <LiveChart x={x} y={y} color={lineColor} min={0} max={100} height={56} />
        <div className="mt-1 text-[10px] uppercase tracking-[0.08em] text-muted">{showMem ? 'mémoire' : 'cpu'} · live</div>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-3">
        <Metric label="CPU" value={last ? `${last.cpu.toFixed(0)}%` : '—'} danger={(last?.cpu ?? 0) >= 90} />
        <Metric label="Mém" value={`${memPct.toFixed(0)}%`} danger={memPct >= 90} />
        <Metric label="Disque" value={`${diskPct.toFixed(0)}%`} danger={diskPct >= 92} />
        <Metric label="Temp" value={last ? `${last.tempC.toFixed(0)}°` : '—'} danger={(last?.tempC ?? 0) >= 85} />
      </div>

      {last && (
        <div className="tabular mt-3 font-mono text-[10px] text-muted">
          {formatBytes(last.memUsed)} / {formatBytes(last.memTotal)} · net ↓ {formatBytes(last.netRxBps)}/s
        </div>
      )}
    </motion.button>
  );
}
