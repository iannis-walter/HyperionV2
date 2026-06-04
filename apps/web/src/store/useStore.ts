import { create } from 'zustand';
import {
  riskFromSample,
  type Alert,
  type Host,
  type MetricSample,
  type ServerMessage,
} from '@hyperion/shared';

const MAX_POINTS = 120; // points conservés par hôte pour les graphes live

export type ConnState = 'connecting' | 'online' | 'reconnecting' | 'offline';

interface StoreState {
  conn: ConnState;
  hosts: Record<string, Host>;
  order: string[];
  series: Record<string, MetricSample[]>;
  alerts: Alert[];
  selectedHost: string | null;
  token: string | null;
  guideOpen: boolean;

  setGuideOpen: (open: boolean) => void;
  setToken: (t: string | null) => void;
  setSelected: (id: string | null) => void;
  applySnapshot: (hosts: Host[], alerts: Alert[]) => void;
  applyMetrics: (samples: MetricSample[]) => void;
  applyAlert: (alert: Alert) => void;
  setHostStatus: (hostId: string, status: 'online' | 'offline') => void;
  setConn: (c: ConnState) => void;
}

export const useStore = create<StoreState>((set) => ({
  conn: 'connecting',
  hosts: {},
  order: [],
  series: {},
  alerts: [],
  selectedHost: null,
  token: typeof localStorage !== 'undefined' ? localStorage.getItem('hyperion_token') : null,
  guideOpen: false,

  setGuideOpen: (open) => set({ guideOpen: open }),

  setToken: (t) =>
    set(() => {
      if (typeof localStorage !== 'undefined') {
        if (t) localStorage.setItem('hyperion_token', t);
        else localStorage.removeItem('hyperion_token');
      }
      return { token: t };
    }),

  setSelected: (id) => set({ selectedHost: id }),

  applySnapshot: (hosts, alerts) =>
    set(() => {
      const map: Record<string, Host> = {};
      for (const h of hosts) map[h.id] = h;
      return {
        hosts: map,
        order: hosts.map((h) => h.id),
        alerts,
      };
    }),

  applyMetrics: (samples) =>
    set((state) => {
      const hosts = { ...state.hosts };
      const series = { ...state.series };
      for (const s of samples) {
        const host = hosts[s.hostId];
        if (host) {
          // État dérivé : le risque est recalculé, jamais stocké à part de la métrique.
          hosts[s.hostId] = { ...host, last: s, status: 'online', risk: riskFromSample(s) };
        }
        const prev = series[s.hostId] ?? [];
        const next = prev.length >= MAX_POINTS ? prev.slice(prev.length - MAX_POINTS + 1) : prev.slice();
        next.push(s);
        series[s.hostId] = next;
      }
      return { hosts, series };
    }),

  applyAlert: (alert) =>
    set((state) => {
      const others = state.alerts.filter((a) => a.id !== alert.id);
      // open/resolved en tête, archivées filtrées hors UI après un délai géré ailleurs.
      return { alerts: [alert, ...others].slice(0, 50) };
    }),

  setHostStatus: (hostId, status) =>
    set((state) => {
      const host = state.hosts[hostId];
      if (!host) return {};
      return { hosts: { ...state.hosts, [hostId]: { ...host, status } } };
    }),

  setConn: (conn) => set({ conn }),
}));

// ── Client WebSocket résilient ───────────────────────────────────────────────

/**
 * - reconnexion avec backoff exponentiel plafonné ;
 * - à la (re)connexion, le serveur renvoie un `snapshot` → resynchronisation complète ;
 * - les ticks `metrics` sont coalescés sur requestAnimationFrame pour ne jamais
 *   re-rendre plus vite que l'écran (anti-jank sous flux à 1 Hz × N hôtes).
 */
export function connectRealtime(): () => void {
  let ws: WebSocket | null = null;
  let backoff = 500;
  let closedByUs = false;
  let rafId: number | null = null;
  let pending: MetricSample[] = [];

  const { applySnapshot, applyMetrics, applyAlert, setHostStatus, setConn } = useStore.getState();

  const flush = () => {
    rafId = null;
    if (pending.length === 0) return;
    applyMetrics(pending);
    pending = [];
  };

  const scheduleFlush = () => {
    if (rafId === null) rafId = requestAnimationFrame(flush);
  };

  const url = () => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${location.host}/ws`;
  };

  const open = () => {
    setConn(backoff === 500 ? 'connecting' : 'reconnecting');
    ws = new WebSocket(url());

    ws.onopen = () => {
      backoff = 500;
      setConn('online');
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string) as ServerMessage;
      switch (msg.type) {
        case 'snapshot':
          applySnapshot(msg.hosts, msg.alerts);
          break;
        case 'metrics':
          // Coalescing : on accumule et on applique au prochain frame.
          pending = msg.samples;
          scheduleFlush();
          break;
        case 'alert':
          applyAlert(msg.alert);
          break;
        case 'host_status':
          setHostStatus(msg.hostId, msg.status);
          break;
      }
    };

    ws.onclose = () => {
      if (closedByUs) return;
      setConn('reconnecting');
      setTimeout(open, backoff);
      backoff = Math.min(backoff * 2, 8000); // plafond 8 s
    };

    ws.onerror = () => ws?.close();
  };

  open();

  return () => {
    closedByUs = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    ws?.close();
  };
}
