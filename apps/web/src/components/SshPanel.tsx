import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { HostRole, SshHostInfo } from '@hyperion/shared';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';
import { apiUrl } from '../lib/api.ts';

const ROLES: HostRole[] = ['web', 'db', 'cache', 'worker', 'edge'];

export function SshPanel() {
  const token = useStore((s) => s.token);
  const setToken = useStore((s) => s.setToken);
  const [hosts, setHosts] = useState<SshHostInfo[]>([]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', host: '', port: '22', username: '', password: '', role: 'edge' as HostRole });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch(apiUrl('/api/ssh'))
      .then((r) => (r.ok ? r.json() : []))
      .then(setHosts)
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

  async function remove(id: string) {
    const res = await fetch(apiUrl(`/api/ssh/${id}`), authed({ method: 'DELETE' }));
    if (res.status === 401) return setToken(null);
    load();
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(
        apiUrl('/api/ssh'),
        authed({
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...form, port: Number(form.port) }),
        }),
      );
      if (res.status === 401) return setToken(null);
      if (!res.ok) {
        const { error: msg } = (await res.json()) as { error?: string };
        setError(msg ?? 'erreur');
        return;
      }
      setForm({ name: '', host: '', port: '22', username: '', password: '', role: 'edge' });
      setAdding(false);
      load();
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-lg border border-line bg-bg px-2 py-1.5 text-sm text-white outline-none transition-colors duration-150 ease-out focus:border-white/30';

  return (
    <aside className="flex w-full flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Hôtes SSH</h2>
        {token ? (
          <button onClick={() => setAdding((v) => !v)} className="text-xs text-muted transition-colors duration-150 ease-out hover:text-white">
            {adding ? 'fermer' : '+ ajouter'}
          </button>
        ) : (
          <span className="text-[10px] uppercase tracking-[0.08em] text-muted/60">lecture seule</span>
        )}
      </div>

      <AnimatePresence>
        {adding && (
          <motion.form
            onSubmit={add}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex flex-col gap-2 overflow-hidden rounded-xl border border-line bg-panelHi p-3"
          >
            <input className={field} placeholder="nom (optionnel)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <div className="flex gap-2">
              <input className={field} placeholder="hôte / IP" required value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} />
              <input className={`${field} w-16`} placeholder="port" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value.replace(/\D/g, '') })} />
            </div>
            <input className={field} placeholder="utilisateur" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            <input className={field} type="password" placeholder="mot de passe" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <select className={field} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as HostRole })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {error && <p className="text-xs text-critical">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white transition-all duration-150 ease-out hover:bg-white/15 active:scale-[0.97] disabled:opacity-40"
            >
              {busy ? 'connexion…' : 'Connecter (lecture seule)'}
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {hosts.length === 0 && !adding && (
        <div className="rounded-xl border border-line bg-panel p-3 text-sm text-muted">Aucun hôte SSH. La collecte se fait sans agent, en lecture seule.</div>
      )}

      {hosts.map((h) => (
        <div key={h.id} className="rounded-xl border border-line bg-panel p-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: h.online ? RISK.healthy.hex : RISK.warning.hex }} />
            <span className="text-sm font-medium text-white">{h.name}</span>
            <span className="ml-auto text-[10px] uppercase tracking-[0.08em] text-muted">{h.online ? 'connecté' : 'connexion'}</span>
          </div>
          <div className="tabular mt-1 font-mono text-[11px] text-muted">
            {h.username}@{h.host}:{h.port} · {h.role}
          </div>
          {token && (
            <button onClick={() => remove(h.id)} className="mt-2 rounded-lg border border-line px-2 py-0.5 text-[11px] text-muted transition-colors duration-150 ease-out hover:text-critical active:scale-[0.97]">
              Déconnecter
            </button>
          )}
        </div>
      ))}
    </aside>
  );
}
