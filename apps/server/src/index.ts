import Fastify from 'fastify';
import cors from '@fastify/cors';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  riskFromSample,
  type AgentMessage,
  type Host,
  type MetricSample,
  type ServerMessage,
} from '@hyperion/shared';
import { Simulator } from './simulator/index.js';
import { MetricStore } from './store/ringBuffer.js';
import { RulesEngine } from './rules/index.js';
import { forecast } from './forecast/index.js';
import { Hub } from './ws/hub.js';
import { Notifier } from './notify/index.js';
import { AuthService } from './auth/index.js';
import type { SshTarget } from './ssh/collector.js';
import { SshManager } from './ssh/manager.js';
import { Scheduler } from './scheduler/index.js';
import { parsePoints } from './http/query.js';

const PORT = Number(process.env.PORT ?? 3001);
const TICK_MS = 1000;
const HISTORY_CAPACITY = 60 * 60; // 1 h de points à 1 Hz (borné en mémoire)

// ── Composition ──────────────────────────────────────────────────────────────
const simulator = new Simulator();
const store = new MetricStore(HISTORY_CAPACITY);
const rules = new RulesEngine(store, (hostId) => simulator.activeIncident(hostId, Date.now()));
const notifier = new Notifier();
const auth = new AuthService();

// Scheduler interne : tâches récurrentes SÛRES (aucune action destructive).
const scheduler = new Scheduler({
  snapshot: () => {
    const list = [...hosts.values()];
    const c = { healthy: 0, warning: 0, critical: 0 };
    for (const h of list) c[h.risk] += 1;
    return `${list.length} hôtes · ${c.healthy} sains, ${c.warning} warn, ${c.critical} crit`;
  },
  digest: () => {
    const open = rules.openAlerts();
    return open.length ? `${open.length} alerte(s) ouverte(s) : ${open.map((a) => a.hostId).join(', ')}` : 'aucune alerte ouverte';
  },
  purge: () => 'historique borné (ring buffer) — rien à purger',
});
scheduler.add({ name: 'Digest des alertes', cron: '*/30 * * * * *', type: 'digest' });
scheduler.add({ name: 'Snapshot du parc', cron: '0 * * * * *', type: 'snapshot' });
scheduler.start();

// Persistance durable optionnelle (lazy : la dépendance n'est chargée qu'avec HYPERION_DB).
let persistent: import('./store/sqlite.js').SqliteStore | null = null;
if (process.env.HYPERION_DB) {
  const { SqliteStore } = await import('./store/sqlite.js');
  persistent = new SqliteStore(process.env.HYPERION_DB);
  console.log(`💾 Persistance SQLite active → ${process.env.HYPERION_DB}`);
}

// État courant des hôtes (dérivé à chaque tick).
const hosts = new Map<string, Host>(simulator.hosts().map((h) => [h.id, h]));
// Hôtes pilotés par le simulateur : seuls ceux-là sont soumis à la détection
// de liveness du tick (les agents réels gèrent leur offline à la déconnexion WS).
const simHostIds = new Set(hosts.keys());

function snapshot(): ServerMessage {
  return { type: 'snapshot', hosts: [...hosts.values()], alerts: rules.openAlerts() };
}

/**
 * Chemin d'ingestion commun au simulateur et aux agents réels : stocke, dérive
 * le risque, persiste, diffuse les métriques puis évalue les règles.
 */
function ingest(samples: MetricSample[], now: number): void {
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

  if (persistent && samples.length) persistent.insertMany(samples);
  if (samples.length) hub.broadcast({ type: 'metrics', samples });

  const { opened, updated, resolved } = rules.evaluate(samples, now);
  for (const alert of [...opened, ...updated, ...resolved]) {
    hub.broadcast({ type: 'alert', alert });
  }
  for (const alert of [...opened, ...updated]) void notifier.onAlert(alert);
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
    const points = parsePoints(req.query.points, 600, HISTORY_CAPACITY);
    // L'historique long terme vient de SQLite si la persistance est active, sinon du ring buffer.
    return persistent ? persistent.history(id, points) : store.history(id, points);
  },
);

// Prévision de saturation (régression linéaire sur l'historique récent).
app.get<{ Params: { id: string } }>('/api/hosts/:id/forecast', async (req, reply) => {
  const { id } = req.params;
  if (!hosts.has(id)) return reply.code(404).send({ error: 'host inconnu' });
  const hist = store.history(id);
  const now = Date.now();
  return { mem: forecast(hist, 'mem', now), disk: forecast(hist, 'disk', now) };
});

// ── Auth (mot de passe + 2FA TOTP) ───────────────────────────────────────────
app.post<{ Body: { password?: string; code?: string } }>('/api/auth/login', async (req, reply) => {
  const { password = '', code = '' } = req.body ?? {};
  const token = auth.login(password, code);
  if (!token) return reply.code(401).send({ error: 'identifiants ou code 2FA invalides' });
  return { token };
});

function requireAuth(req: { headers: Record<string, unknown> }): boolean {
  const header = String(req.headers['authorization'] ?? '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
  return auth.verify(token);
}

// Action sûre gâtée derrière l'auth : acquitter une alerte (pas d'action destructive).
app.post<{ Params: { id: string } }>('/api/alerts/:id/ack', async (req, reply) => {
  if (!requireAuth(req)) return reply.code(401).send({ error: 'authentification requise' });
  const alert = rules.acknowledge(req.params.id);
  if (!alert) return reply.code(404).send({ error: 'alerte inconnue ou déjà résolue' });
  hub.broadcast({ type: 'alert', alert });
  return { ok: true, alert };
});

// ── Scheduler interne (tâches récurrentes sûres) ─────────────────────────────
app.get('/api/tasks', async () => scheduler.list());

app.post<{ Body: { name?: string; cron?: string; type?: 'snapshot' | 'digest' | 'purge' } }>(
  '/api/tasks',
  async (req, reply) => {
    if (!requireAuth(req)) return reply.code(401).send({ error: 'authentification requise' });
    const { name, cron, type } = req.body ?? {};
    if (!name || !cron || !type) return reply.code(400).send({ error: 'name, cron et type requis' });
    try {
      return scheduler.add({ name, cron, type });
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }
  },
);

app.delete<{ Params: { id: string } }>('/api/tasks/:id', async (req, reply) => {
  if (!requireAuth(req)) return reply.code(401).send({ error: 'authentification requise' });
  return { ok: scheduler.remove(req.params.id) };
});

app.post<{ Params: { id: string } }>('/api/tasks/:id/run', async (req, reply) => {
  if (!requireAuth(req)) return reply.code(401).send({ error: 'authentification requise' });
  const task = scheduler.runNow(req.params.id);
  if (!task) return reply.code(404).send({ error: 'tâche inconnue' });
  return task;
});

// ── Hôtes SSH agentless (gestion à chaud, lecture seule côté cible) ───────────
app.get('/api/ssh', async () => ssh.list()); // jamais de secret renvoyé

app.post<{
  Body: {
    name?: string;
    host?: string;
    port?: number;
    username?: string;
    password?: string;
    privateKey?: string;
    role?: SshTarget['role'];
    mount?: string;
  };
}>('/api/ssh', async (req, reply) => {
  if (!requireAuth(req)) return reply.code(401).send({ error: 'authentification requise' });
  const b = req.body ?? {};
  if (!b.host || !b.username || (!b.password && !b.privateKey)) {
    return reply.code(400).send({ error: 'host, username et (password ou privateKey) requis' });
  }
  const info = ssh.add({
    name: b.name || b.host,
    role: b.role ?? 'edge',
    host: b.host,
    port: b.port ?? 22,
    username: b.username,
    password: b.password,
    privateKey: b.privateKey,
    mount: b.mount,
  });
  registerSshHost(info);
  return info;
});

app.delete<{ Params: { id: string } }>('/api/ssh/:id', async (req, reply) => {
  if (!requireAuth(req)) return reply.code(401).send({ error: 'authentification requise' });
  const { id } = req.params;
  const removed = ssh.remove(id);
  if (removed) {
    hosts.delete(id);
    hub.broadcast(snapshot());
  }
  return { ok: removed };
});

// ── WebSocket : deux canaux (dashboard /ws, agents /ingest) sur le même serveur.
// `noServer` + routage manuel de l'upgrade par chemin (deux WSS avec l'option
// `server` entreraient en conflit sur l'événement upgrade).
const wss = new WebSocketServer({ noServer: true });
const ingestWss = new WebSocketServer({ noServer: true });
const hub = new Hub(wss, snapshot);
setupIngest(ingestWss);

app.server.on('upgrade', (req, socket, head) => {
  const path = (req.url ?? '').split('?')[0];
  if (path === '/ws') {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  } else if (path === '/ingest') {
    ingestWss.handleUpgrade(req, socket, head, (ws) => ingestWss.emit('connection', ws, req));
  } else {
    socket.destroy();
  }
});

// ── Boucle temps réel (simulateur) ───────────────────────────────────────────
function tick(): void {
  const now = Date.now();
  const samples = simulator.sample(now);
  const sampledIds = new Set(samples.map((s) => s.hostId));

  ingest(samples, now);

  // Liveness : un hôte SIMULÉ absent du tick et précédemment en ligne passe offline.
  for (const id of simHostIds) {
    const host = hosts.get(id);
    if (host && !sampledIds.has(id) && host.status === 'online') {
      host.status = 'offline';
      hub.broadcast({ type: 'host_status', hostId: id, status: 'offline' });
    }
  }
}

// ── Canal d'ingestion des agents réels (/ingest) ─────────────────────────────
function setupIngest(server: WebSocketServer): void {
  server.on('connection', (ws: WebSocket) => {
    let hostId: string | null = null;

    ws.on('message', (raw) => {
      let msg: AgentMessage;
      try {
        msg = JSON.parse(raw.toString()) as AgentMessage;
      } catch {
        return;
      }

      if (msg.type === 'register') {
        hostId = msg.host.id;
        const existing = hosts.get(hostId);
        hosts.set(hostId, {
          id: hostId,
          name: msg.host.name,
          role: msg.host.role,
          status: 'online',
          risk: existing?.risk ?? 'healthy',
          last: existing?.last ?? null,
        });
        // Les dashboards découvrent le nouvel hôte via un snapshot complet.
        hub.broadcast(snapshot());
        console.log(`🔌 Agent connecté : ${hostId} (${msg.host.role})`);
      } else if (msg.type === 'sample' && hostId) {
        // On fait confiance à l'id enregistré (un agent ne pousse que son hôte).
        ingest([{ ...msg.sample, hostId }], Date.now());
      }
    });

    const onGone = () => {
      if (hostId) {
        const host = hosts.get(hostId);
        if (host) {
          host.status = 'offline';
          hub.broadcast({ type: 'host_status', hostId, status: 'offline' });
        }
        console.log(`🔌 Agent déconnecté : ${hostId}`);
      }
    };
    ws.on('close', onGone);
    ws.on('error', onGone);
  });
}

// ── Collecte agentless en SSH (lecture seule), gérée à chaud via SshManager ───
const ssh = new SshManager(
  (sample) => ingest([sample], Date.now()),
  (id, online) => {
    const host = hosts.get(id);
    if (!host) return;
    const next = online ? 'online' : 'offline';
    if (host.status !== next) {
      host.status = next;
      hub.broadcast({ type: 'host_status', hostId: id, status: next });
    }
  },
);

/** Enregistre l'hôte dans le parc (visible immédiatement, offline jusqu'au 1er tick). */
function registerSshHost(t: { id: string; name: string; role: SshTarget['role'] }): void {
  hosts.set(t.id, { id: t.id, name: t.name, role: t.role, status: 'offline', risk: 'healthy', last: null });
  hub.broadcast(snapshot());
}

function setupSshFromEnv(): void {
  const raw = process.env.HYPERION_SSH_HOSTS;
  if (!raw) return;
  let targets: SshTarget[];
  try {
    targets = JSON.parse(raw) as SshTarget[];
  } catch {
    console.error('⚠️  HYPERION_SSH_HOSTS : JSON invalide, collecte SSH désactivée.');
    return;
  }
  for (const t of targets) {
    const info = ssh.add(t);
    registerSshHost(info);
    console.log(`🔐 Collecteur SSH agentless → ${info.username}@${info.host}:${info.port} (${info.id})`);
  }
}

setupSshFromEnv();

// ── Démarrage ────────────────────────────────────────────────────────────────
await app.listen({ port: PORT, host: '0.0.0.0' });
setInterval(tick, TICK_MS);
console.log(`⚡ Hyperion server — http://localhost:${PORT}  ·  ws://localhost:${PORT}/ws  ·  ingest ws://…/ingest`);
console.log(
  `   ${hosts.size} hôtes simulés · tick ${TICK_MS} ms · incidents : mém web-03, CPU worker-02, disque db-01`,
);
console.log(`🔐 2FA — scanne ce secret dans ton authenticator :\n   ${auth.otpauthUri()}`);
