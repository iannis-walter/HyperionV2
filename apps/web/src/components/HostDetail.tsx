import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { formatBytes, pct, type Host, type MetricSample } from '@hyperion/shared';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';
import { apiUrl } from '../lib/api.ts';
import { LiveChart } from './LiveChart.tsx';

/** Fusionne l'historique REST (seed) avec le flux live du store, dédoublonné par ts. */
function useMergedSeries(hostId: string): MetricSample[] {
  const live = useStore((s) => s.series[hostId]);
  const [seed, setSeed] = useState<MetricSample[]>([]);

  useEffect(() => {
    let cancelled = false;
    setSeed([]);
    fetch(apiUrl(`/api/hosts/${hostId}/history?points=200`))
      .then((r) => (r.ok ? r.json() : []))
      .then((data: MetricSample[]) => {
        if (!cancelled) setSeed(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hostId]);

  return useMemo(() => {
    const byTs = new Map<number, MetricSample>();
    for (const s of seed) byTs.set(s.ts, s);
    for (const s of live ?? []) byTs.set(s.ts, s);
    return [...byTs.values()].sort((a, b) => a.ts - b.ts);
  }, [seed, live]);
}

interface ForecastEntry {
  metric: 'mem' | 'disk';
  usedPct: number;
  slopePctPerMin: number;
  r2: number;
  etaSaturation: number | null;
}
type ForecastResponse = { mem: ForecastEntry | null; disk: ForecastEntry | null };

/** Récupère la prévision de saturation (régression côté serveur), rafraîchie périodiquement. */
function useForecast(hostId: string): ForecastResponse | null {
  const [data, setData] = useState<ForecastResponse | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch(apiUrl(`/api/hosts/${hostId}/forecast`))
        .then((r) => (r.ok ? r.json() : null))
        .then((d: ForecastResponse | null) => {
          if (!cancelled) setData(d);
        })
        .catch(() => undefined);
    load();
    const t = setInterval(load, 3000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [hostId]);
  return data;
}

function ForecastRow({ label, f }: { label: string; f: ForecastEntry | null }) {
  if (!f) return null;
  const rising = f.slopePctPerMin > 0.05;
  const eta = f.etaSaturation;
  const etaMin = eta ? Math.max(1, Math.round((eta - Date.now()) / 60000)) : null;
  const color = etaMin !== null && etaMin <= 5 ? RISK.critical.hex : rising ? RISK.warning.hex : RISK.healthy.hex;
  return (
    <div className="flex items-center justify-between py-1.5 font-mono text-sm">
      <span className="text-muted">{label}</span>
      <span style={{ color }}>
        {rising ? `+${f.slopePctPerMin.toFixed(1)} %/min` : 'stable'}
        {etaMin !== null ? ` · saturation ~${etaMin} min` : ' · pas de saturation prévue'}
        <span className="ml-2 text-[10px] text-muted">R² {f.r2.toFixed(2)}</span>
      </span>
    </div>
  );
}

function ChartPanel({
  title,
  unit,
  value,
  color,
  x,
  y,
  max,
  fmtY,
}: {
  title: string;
  unit: string;
  value: string;
  color: string;
  x: number[];
  y: number[];
  max?: number;
  fmtY?: (v: number) => string;
}) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</span>
        <span className="font-mono text-lg text-white">
          {value}
          <span className="ml-0.5 text-xs text-muted">{unit}</span>
        </span>
      </div>
      <div className="mt-2">
        <LiveChart x={x} y={y} color={color} height={120} max={max} showAxes fmtY={fmtY} />
      </div>
    </div>
  );
}

export function HostDetail({ host }: { host: Host }) {
  const setSelected = useStore((s) => s.setSelected);
  const samples = useMergedSeries(host.id);
  const fcast = useForecast(host.id);
  const risk = RISK[host.risk];
  const last = host.last;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setSelected]);

  const x = samples.map((s) => s.ts / 1000);
  const cpu = samples.map((s) => s.cpu);
  const mem = samples.map((s) => pct(s.memUsed, s.memTotal));
  const disk = samples.map((s) => pct(s.diskUsed, s.diskTotal));
  const net = samples.map((s) => s.netRxBps);
  const temp = samples.map((s) => s.tempC);

  const pctFmt = (v: number) => `${v.toFixed(0)}%`;
  const bytesFmt = (v: number) => formatBytes(v);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/50 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setSelected(null)}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label={`Détail de l'hôte ${host.name}`}
        className="h-full w-full max-w-3xl overflow-y-auto border-l border-line bg-bg p-6 shadow-2xl"
        initial={{ x: 48, opacity: 0.6 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 48, opacity: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: risk.hex }} />
            <div>
              <h2 className="font-mono text-xl font-bold text-white">{host.name}</h2>
              <span className="text-xs uppercase tracking-wider text-muted">
                {host.role} · {host.status === 'offline' ? 'hors ligne' : risk.label}
              </span>
            </div>
          </div>
          <button
            onClick={() => setSelected(null)}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted transition-colors duration-150 ease-out hover:border-white/20 hover:text-white active:scale-[0.97]"
          >
            Fermer
          </button>
        </header>

        {last && (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-2">
            <ChartPanel
              title="CPU"
              unit="%"
              value={last.cpu.toFixed(0)}
              color={cpu.at(-1)! >= 90 ? RISK.critical.hex : cpu.at(-1)! >= 75 ? RISK.warning.hex : RISK.healthy.hex}
              x={x}
              y={cpu}
              max={100}
              fmtY={pctFmt}
            />
            <ChartPanel
              title="Mémoire"
              unit="%"
              value={pct(last.memUsed, last.memTotal).toFixed(0)}
              color={mem.at(-1)! >= 90 ? RISK.critical.hex : mem.at(-1)! >= 75 ? RISK.warning.hex : RISK.healthy.hex}
              x={x}
              y={mem}
              max={100}
              fmtY={pctFmt}
            />
            <ChartPanel
              title="Disque"
              unit="%"
              value={pct(last.diskUsed, last.diskTotal).toFixed(0)}
              color={disk.at(-1)! >= 92 ? RISK.critical.hex : disk.at(-1)! >= 80 ? RISK.warning.hex : RISK.healthy.hex}
              x={x}
              y={disk}
              max={100}
              fmtY={pctFmt}
            />
            <ChartPanel
              title="Réseau ↓"
              unit="/s"
              value={formatBytes(last.netRxBps)}
              color="oklch(0.72 0.03 60)"
              x={x}
              y={net}
              fmtY={bytesFmt}
            />
            <ChartPanel
              title="Température"
              unit="°C"
              value={last.tempC.toFixed(0)}
              color={temp.at(-1)! >= 85 ? RISK.critical.hex : temp.at(-1)! >= 75 ? RISK.warning.hex : RISK.healthy.hex}
              x={x}
              y={temp}
              max={100}
              fmtY={(v) => `${v.toFixed(0)}°`}
            />
            <div className="rounded-xl border border-line bg-panel p-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Détails</span>
              <dl className="mt-3 space-y-1.5 font-mono text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Mémoire</dt>
                  <dd className="text-white">
                    {formatBytes(last.memUsed)} / {formatBytes(last.memTotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Disque</dt>
                  <dd className="text-white">
                    {formatBytes(last.diskUsed)} / {formatBytes(last.diskTotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Réseau ↑</dt>
                  <dd className="text-white">{formatBytes(last.netTxBps)}/s</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Points</dt>
                  <dd className="text-white">{samples.length}</dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {fcast && (fcast.mem || fcast.disk) && (
          <div className="mt-4 rounded-xl border border-line bg-panel p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Prévision de saturation
              </span>
              <span className="text-[10px] text-muted">régression linéaire · historique récent</span>
            </div>
            <div className="mt-2 divide-y divide-line">
              <ForecastRow label="Mémoire" f={fcast.mem} />
              <ForecastRow label="Disque" f={fcast.disk} />
            </div>
          </div>
        )}
      </motion.section>
    </motion.div>
  );
}

/** Monte l'overlay quand un hôte est sélectionné. */
export function HostDetailLayer() {
  const selectedId = useStore((s) => s.selectedHost);
  const host = useStore((s) => (s.selectedHost ? s.hosts[s.selectedHost] : null));
  return <AnimatePresence>{selectedId && host && <HostDetail key={selectedId} host={host} />}</AnimatePresence>;
}
