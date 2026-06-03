import Fastify from 'fastify';
import cors from '@fastify/cors';
import { WebSocketServer } from 'ws';
import {
  riskFromSample,
  type Host,
  type ServerMessage,
} from '@hyperion/shared';
import { Simulator } from './simulator/index.js';
import { MetricStore } from './store/ringBuffer.js';
import { RulesEngine } from './rules/index.js';
import { Hub } from './ws/hub.js';
import { Notifier } from './notify/index.js';

const PORT = Number(process.env.PORT ?? 3001);
const TICK_MS = 1000;
const HISTORY_CAPACITY = 60 * 60; // 1 h de points à 1 Hz (borné en mémoire)

// ── Composition ──────────────────────────────────────────────────────────────
const simulator = new Simulator();
const store = new MetricStore(HISTORY_CAPACITY);
const rules = new RulesEngine(store, (hostId) => simulator.activeIncident(hostId, Date.now()));
const notifier = new Notifier();

// Persistance durable optionnelle (lazy : la dépendance n'est chargée qu'avec HYPERION_DB).
let persistent: import('./store/sqlite.js').SqliteStore | null = null;
if (process.env.HYPERION_DB) {
  const { SqliteStore } = await import('./store/sqlite.js');
  persistent = new SqliteStore(process.env.HYPERION_DB);
  console.log(`💾 Persistance SQLite active → ${process.env.HYPERION_DB}`);
}

// État courant des hôtes (dérivé à chaque tick).
const hosts = new Map<string, Host>(simulator.hosts().map((h) => [h.id, h]));

function snapshot(): ServerMessage {
  return { type: 'snapshot', hosts: [...hosts.values()], alerts: rules.openAlerts() };
}

// ── HTTP (Fastify) ───────────────────────────────────────────────────────────
const app = Fastify({ logger: false });
await app.register(cors, { origin: true });

app.get('/api/health', async () => ({ ok: true, clients: hub.clientCount }));

app.get('/api/hosts', async () => [...hosts.values()]);

app.get<{ Params: { id: string }; Querystring: { points?: string } }>(
  '/api/hosts/:id/history',
  async (req, reply) => {
    const { id } = req.params;
    if (!hosts.has(id)) return reply.code(404).send({ error: 'host inconnu' });
    const points = req.query.points ? Number(req.query.points) : 600;
    // L'historique long terme vient de SQLite si la persistance est active, sinon du ring buffer.
    return persistent ? persistent.history(id, points) : store.history(id, points);
  },
);

// ── WebSocket (ws, monté sur le serveur HTTP de Fastify) ─────────────────────
const wss = new WebSocketServer({ server: app.server, path: '/ws' });
const hub = new Hub(wss, snapshot);

// ── Boucle temps réel ────────────────────────────────────────────────────────
function tick(): void {
  const now = Date.now();
  const samples = simulator.sample(now);
  const sampledIds = new Set(samples.map((s) => s.hostId));

  for (const s of samples) {
    store.push(s);
    const host = hosts.get(s.hostId);
    if (host) {
      host.last = s;
      host.risk = riskFromSample(s);
      if (host.status === 'offline') {
        host.status = 'online';
        hub.broadcast({ type: 'host_status', hostId: host.id, status: 'online' });
      }
    }
  }

  // Liveness : un hôte absent du tick et précédemment en ligne passe offline.
  for (const host of hosts.values()) {
    if (!sampledIds.has(host.id) && host.status === 'online') {
      host.status = 'offline';
      hub.broadcast({ type: 'host_status', hostId: host.id, status: 'offline' });
    }
  }

  if (persistent && samples.length) persistent.insertMany(samples);

  // Diffusion du batch de métriques (un seul message pour tous les hôtes).
  hub.broadcast({ type: 'metrics', samples });

  // Évaluation des règles → alertes enrichies.
  const { opened, updated, resolved } = rules.evaluate(samples, now);
  for (const alert of [...opened, ...updated, ...resolved]) {
    hub.broadcast({ type: 'alert', alert });
  }
  // Notifie sur ouverture ET escalade vers critical (dédupliqué côté Notifier).
  for (const alert of [...opened, ...updated]) void notifier.onAlert(alert);
}

// ── Démarrage ────────────────────────────────────────────────────────────────
await app.listen({ port: PORT, host: '0.0.0.0' });
setInterval(tick, TICK_MS);
console.log(`⚡ Hyperion server — http://localhost:${PORT}  ·  ws://localhost:${PORT}/ws`);
console.log(
  `   ${hosts.size} hôtes simulés · tick ${TICK_MS} ms · incidents : mém web-03, CPU worker-02, disque db-01`,
);
