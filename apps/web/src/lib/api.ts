/**
 * Base de l'API. En dev, vide → les requêtes `/api/...` passent par le proxy Vite.
 * En prod (Vercel), `VITE_API_URL` pointe vers le backend hébergé (Fly.io),
 * car il n'y a plus de proxy same-origin.
 */
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

/** URL absolue d'un endpoint REST. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

/** URL du WebSocket, dérivée de la base API (ou de l'origine courante en dev). */
export function wsUrl(path: string): string {
  if (API_BASE) return `${API_BASE.replace(/^http/, 'ws')}${path}`;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}${path}`;
}
