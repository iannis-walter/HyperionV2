import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ScheduledTask, TaskType } from '@hyperion/shared';
import { useStore } from '../store/useStore.ts';
import { apiUrl } from '../lib/api.ts';

const TYPE_LABEL: Record<TaskType, string> = {
  snapshot: 'Snapshot parc',
  digest: 'Digest alertes',
  purge: 'Purge historique',
};

function timeAgo(ts?: number): string {
  if (!ts) return 'jamais';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `il y a ${s}s`;
  return `il y a ${Math.round(s / 60)}min`;
}

export function TasksPanel() {
  const token = useStore((s) => s.token);
  const setToken = useStore((s) => s.setToken);
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [cron, setCron] = useState('*/30 * * * * *');
  const [type, setType] = useState<TaskType>('digest');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(apiUrl('/api/tasks'))
      .then((r) => (r.ok ? r.json() : []))
      .then(setTasks)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const authed = (extra: RequestInit = {}): RequestInit => ({
    ...extra,
    headers: { ...extra.headers, authorization: `Bearer ${token}` },
  });

  async function runNow(id: string) {
    const res = await fetch(apiUrl(`/api/tasks/${id}/run`), authed({ method: 'POST' }));
    if (res.status === 401) return setToken(null);
    load();
  }
  async function remove(id: string) {
    const res = await fetch(apiUrl(`/api/tasks/${id}`), authed({ method: 'DELETE' }));
    if (res.status === 401) return setToken(null);
    load();
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(
      apiUrl('/api/tasks'),
      authed({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, cron, type }) }),
    );
    if (res.status === 401) return setToken(null);
    if (!res.ok) {
      const { error: msg } = (await res.json()) as { error?: string };
      setError(msg ?? 'erreur');
      return;
    }
    setName('');
    setAdding(false);
    load();
  }

  return (
    <aside className="flex w-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Tâches planifiées</h2>
        {token && (
          <button onClick={() => setAdding((v) => !v)} className="text-xs text-muted hover:text-white">
            {adding ? '×' : '+ ajouter'}
          </button>
        )}
      </div>

      <AnimatePresence>
        {adding && (
          <motion.form
            onSubmit={add}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-xl border border-line bg-panelHi p-3"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom de la tâche"
              required
              className="w-full rounded-lg border border-line bg-bg px-2 py-1.5 text-sm text-white outline-none focus:border-white/30"
            />
            <div className="mt-2 flex gap-2">
              <input
                value={cron}
                onChange={(e) => setCron(e.target.value)}
                className="flex-1 rounded-lg border border-line bg-bg px-2 py-1.5 font-mono text-xs text-white outline-none focus:border-white/30"
              />
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TaskType)}
                className="rounded-lg border border-line bg-bg px-2 py-1.5 text-xs text-white outline-none"
              >
                <option value="digest">Digest</option>
                <option value="snapshot">Snapshot</option>
                <option value="purge">Purge</option>
              </select>
            </div>
            {error && <p className="mt-2 text-xs text-critical">{error}</p>}
            <button type="submit" className="mt-2 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white transition-all duration-150 ease-out hover:bg-white/15 active:scale-[0.97]">
              Créer
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {tasks.length === 0 && <div className="rounded-xl border border-line bg-panel p-3 text-sm text-muted">Aucune tâche.</div>}

      {tasks.map((t) => (
        <div key={t.id} className="rounded-xl border border-line bg-panel p-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-white">{t.name}</span>
            <span className="ml-auto font-mono text-[10px] text-muted">{t.cron}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-muted">{TYPE_LABEL[t.type]}</div>
          <div className="mt-1.5 text-[11px] text-white/70">
            {t.lastRunSummary ? `« ${t.lastRunSummary} » · ${timeAgo(t.lastRunAt)}` : 'pas encore exécutée'}
          </div>
          {token && (
            <div className="mt-2 flex gap-2">
              <button onClick={() => runNow(t.id)} className="rounded-lg border border-line px-2 py-0.5 text-[11px] text-white/80 transition-colors duration-150 ease-out hover:border-white/20 hover:bg-white/5 active:scale-[0.97]">
                Exécuter
              </button>
              <button onClick={() => remove(t.id)} className="rounded-lg border border-line px-2 py-0.5 text-[11px] text-muted transition-colors duration-150 ease-out hover:text-critical active:scale-[0.97]">
                Supprimer
              </button>
            </div>
          )}
        </div>
      ))}
    </aside>
  );
}
