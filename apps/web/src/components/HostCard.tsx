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

function Metric({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] uppercase tracking-wider text-muted">{label}</span>
      <span className={`font-mono text-sm ${danger ? 'text-critical' : 'text-white'}`}>{value}</span>
    </div>
  );
}

export function HostCard({ host, series, selected, onSelect }: HostCardProps) {
  const risk = RISK[host.risk];
  const last = host.last;
  const offline = host.status === 'offline';

  const memPct = last ? pct(last.memUsed, last.memTotal) : 0;
  const diskPct = last ? pct(last.diskUsed, last.diskTotal) : 0;

  // Le graphe suit la métrique la plus chargée (CPU vs mémoire).
  const showMem = memPct > (last?.cpu ?? 0);
  const x = series.map((s) => s.ts / 1000);
  const y = series.map((s) => (showMem ? pct(s.memUsed, s.memTotal) : s.cpu));

  return (
    <motion.button
      layout
      onClick={onSelect}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: offline ? 0.55 : 1, y: 0 }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.99 }}
      transition={{ layout: { duration: 0.45, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.3 } }}
      className={`group relative text-left rounded-2xl border bg-panel p-4 transition-colors hover:bg-panelHi
        ${selected ? 'border-white/30' : 'border-line'}
        ${host.risk === 'critical' ? 'animate-pulseRing' : ''}`}
      style={{ borderColor: host.risk === 'critical' ? risk.hex : undefined }}
    >
      {/* Risk zone : liseré coloré à gauche */}
      <span
        className="absolute left-0 top-4 bottom-4 w-1 rounded-full transition-colors"
        style={{ backgroundColor: risk.hex }}
      />

      <div className="flex items-center justify-between pl-2">
        <div>
          <div className="font-semibold text-white">{host.name}</div>
          <div className="text-[11px] uppercase tracking-wider text-muted">{host.role}</div>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider"
          style={{ color: risk.hex, backgroundColor: `${risk.hex}1f` }}
        >
          {offline ? 'offline' : risk.label}
        </span>
      </div>

      <div className="mt-3 pl-2">
        <LiveChart x={x} y={y} color={risk.hex} min={0} max={100} height={56} />
        <div className="mt-1 text-[10px] text-muted">{showMem ? 'mémoire' : 'CPU'} · live</div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2 pl-2">
        <Metric label="CPU" value={last ? `${last.cpu.toFixed(0)}%` : '—'} danger={(last?.cpu ?? 0) >= 90} />
        <Metric label="Mém" value={`${memPct.toFixed(0)}%`} danger={memPct >= 90} />
        <Metric label="Disque" value={`${diskPct.toFixed(0)}%`} danger={diskPct >= 92} />
        <Metric label="Temp" value={last ? `${last.tempC.toFixed(0)}°` : '—'} danger={(last?.tempC ?? 0) >= 85} />
      </div>

      {last && (
        <div className="mt-2 pl-2 text-[10px] text-muted">
          {formatBytes(last.memUsed)} / {formatBytes(last.memTotal)} · net ↓{formatBytes(last.netRxBps)}/s
        </div>
      )}
    </motion.button>
  );
}
