import { AnimatePresence } from 'framer-motion';
import { useStore } from '../store/useStore.ts';
import { RISK_WEIGHT } from '../theme/risk.ts';
import { HostCard } from './HostCard.tsx';

export function HostGrid() {
  const hosts = useStore((s) => s.hosts);
  const order = useStore((s) => s.order);
  const series = useStore((s) => s.series);
  const selected = useStore((s) => s.selectedHost);
  const setSelected = useStore((s) => s.setSelected);

  // Tri réactif : le plus urgent en tête (les cartes s'animent à la bascule).
  const sorted = [...order]
    .map((id) => hosts[id])
    .filter(Boolean)
    .sort((a, b) => RISK_WEIGHT[a.risk] - RISK_WEIGHT[b.risk] || a.name.localeCompare(b.name));

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <AnimatePresence>
        {sorted.map((host) => (
          <HostCard
            key={host.id}
            host={host}
            series={series[host.id] ?? []}
            selected={selected === host.id}
            onSelect={() => setSelected(selected === host.id ? null : host.id)}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
