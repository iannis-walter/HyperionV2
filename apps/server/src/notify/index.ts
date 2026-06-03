import type { Alert } from '@hyperion/shared';

/**
 * Notifier proactif. Envoie les alertes critiques vers un webhook Slack si
 * `SLACK_WEBHOOK_URL` est défini ; sinon, log en console (la démo reste autonome).
 */
export class Notifier {
  private readonly webhook = process.env.SLACK_WEBHOOK_URL;
  /** IDs déjà notifiés : une alerte qui ouvre en warning puis escalade en critical ne notifie qu'une fois. */
  private readonly notified = new Set<string>();

  async onAlert(alert: Alert): Promise<void> {
    if (alert.severity !== 'critical') return;
    if (this.notified.has(alert.id)) return;
    this.notified.add(alert.id);
    const text = `🔴 *${alert.hostId}* — ${alert.narrative}`;

    if (!this.webhook) {
      console.log(`[notify] (Slack non configuré) ${text}`);
      return;
    }
    try {
      await fetch(this.webhook, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
    } catch (err) {
      console.error('[notify] échec de l’envoi Slack:', err);
    }
  }
}
