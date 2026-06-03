import os from 'node:os';
import { WebSocket } from 'ws';
import type { AgentMessage, HostRole } from '@hyperion/shared';
import { MetricsCollector } from './metrics.js';

/**
 * Agent Hyperion : lit les vraies métriques de CETTE machine et les pousse au
 * serveur via WebSocket, en parlant le même protocole que le simulateur.
 *
 * Config par variables d'environnement :
 *   HYPERION_SERVER  ws(s)://host:port   (défaut ws://localhost:3001)
 *   HYPERION_ROLE    web|db|cache|worker|edge (défaut worker)
 *   HYPERION_HOST    nom d'hôte affiché  (défaut os.hostname())
 *   HYPERION_MOUNT   point de montage surveillé (défaut /)
 *   INTERVAL_MS      période d'échantillonnage (défaut 1000)
 */

const SERVER = (process.env.HYPERION_SERVER ?? 'ws://localhost:3001').replace(/\/$/, '');
const URL = `${SERVER}/ingest`;
const ROLE = (process.env.HYPERION_ROLE as HostRole) ?? 'worker';
const HOST_NAME = process.env.HYPERION_HOST ?? os.hostname();
const HOST_ID = HOST_NAME;
const MOUNT = process.env.HYPERION_MOUNT ?? '/';
const INTERVAL_MS = Number(process.env.INTERVAL_MS ?? 1000);

const collector = new MetricsCollector(HOST_ID, MOUNT);

let backoff = 500;

function send(ws: WebSocket, msg: AgentMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function connect(): void {
  const ws = new WebSocket(URL);
  let timer: NodeJS.Timeout | null = null;

  ws.on('open', () => {
    backoff = 500;
    console.log(`✅ Agent ${HOST_ID} (${ROLE}) connecté à ${URL}`);
    send(ws, { type: 'register', host: { id: HOST_ID, name: HOST_NAME, role: ROLE } });

    timer = setInterval(async () => {
      try {
        const sample = await collector.sample();
        send(ws, { type: 'sample', sample });
      } catch (err) {
        console.error('échec de l’échantillonnage:', err);
      }
    }, INTERVAL_MS);
  });

  const cleanup = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  ws.on('close', () => {
    cleanup();
    console.warn(`⚠️  Connexion perdue, reconnexion dans ${backoff} ms…`);
    setTimeout(connect, backoff);
    backoff = Math.min(backoff * 2, 8000);
  });

  ws.on('error', (err) => {
    console.error('erreur WebSocket:', (err as Error).message);
    ws.close();
  });
}

console.log(`🛰️  Hyperion agent — hôte ${HOST_ID} · rôle ${ROLE} · cible ${URL}`);
connect();
