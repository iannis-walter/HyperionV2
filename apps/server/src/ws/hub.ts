import type { WebSocket, WebSocketServer } from 'ws';
import type { ServerMessage } from '@hyperion/shared';

/**
 * Hub WebSocket : gère le cycle de vie des clients et la diffusion.
 *
 * Détails « durs » du temps réel mis en avant ici :
 *  - chaque nouveau client reçoit un `snapshot` complet pour se resynchroniser
 *    (utile aussi après une reconnexion côté client) ;
 *  - backpressure : si le buffer d'envoi d'un socket est saturé, on *droppe* les
 *    ticks `metrics` pour ce client (la prochaine valeur arrive dans 1 s de toute
 *    façon), mais jamais les `alert` (events rares et importants).
 */

const MAX_BUFFERED = 1 << 20; // 1 Mio : au-delà, le client est en retard → on le ménage

export class Hub {
  private readonly clients = new Set<WebSocket>();

  constructor(
    wss: WebSocketServer,
    private readonly snapshotFor: () => ServerMessage,
  ) {
    wss.on('connection', (ws) => this.onConnection(ws));
  }

  private onConnection(ws: WebSocket): void {
    this.clients.add(ws);
    this.sendTo(ws, this.snapshotFor(), true);
    ws.on('close', () => this.clients.delete(ws));
    ws.on('error', () => this.clients.delete(ws));
  }

  broadcast(msg: ServerMessage): void {
    const droppable = msg.type === 'metrics';
    const payload = JSON.stringify(msg);
    for (const ws of this.clients) {
      if (ws.readyState !== ws.OPEN) continue;
      if (droppable && ws.bufferedAmount > MAX_BUFFERED) continue; // backpressure
      ws.send(payload);
    }
  }

  private sendTo(ws: WebSocket, msg: ServerMessage, force = false): void {
    if (ws.readyState !== ws.OPEN) return;
    if (!force && ws.bufferedAmount > MAX_BUFFERED) return;
    ws.send(JSON.stringify(msg));
  }

  get clientCount(): number {
    return this.clients.size;
  }
}
