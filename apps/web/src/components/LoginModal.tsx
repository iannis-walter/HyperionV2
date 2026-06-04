import { useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store/useStore.ts';
import { RISK } from '../theme/risk.ts';
import { apiUrl } from '../lib/api.ts';

/** Modal d'authentification : mot de passe + code 2FA (TOTP). */
export function LoginModal({ onClose }: { onClose: () => void }) {
  const setToken = useStore((s) => s.setToken);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password, code }),
      });
      if (!res.ok) {
        setError('Mot de passe ou code 2FA invalide.');
        return;
      }
      const { token } = (await res.json()) as { token: string };
      setToken(token);
      onClose();
    } catch {
      setError('Serveur injoignable.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.96, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        className="w-80 rounded-2xl border border-line bg-panel p-6"
      >
        <h2 className="text-lg font-semibold text-white">Connexion opérateur</h2>
        <p className="mt-1 text-xs text-muted">Requiert mot de passe + code 2FA (TOTP).</p>

        <label className="mt-4 block text-xs uppercase tracking-wider text-muted">Mot de passe</label>
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-white outline-none focus:border-white/30"
        />

        <label className="mt-3 block text-xs uppercase tracking-wider text-muted">Code 2FA</label>
        <input
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          placeholder="123456"
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 font-mono text-sm tracking-widest text-white outline-none focus:border-white/30"
        />

        {error && <p className="mt-3 text-xs" style={{ color: RISK.critical.hex }}>{error}</p>}

        <div className="mt-5 flex items-center gap-2">
          <button
            type="submit"
            disabled={busy || !password || code.length < 6}
            className="rounded-lg bg-white/10 px-4 py-2 text-sm text-white transition-all duration-150 ease-out hover:bg-white/15 active:scale-[0.97] disabled:opacity-40"
          >
            {busy ? '…' : 'Se connecter'}
          </button>
          <button type="button" onClick={onClose} className="px-3 py-2 text-sm text-muted transition-colors duration-150 ease-out hover:text-white">
            Annuler
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}
