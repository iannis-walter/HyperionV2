import Database from 'better-sqlite3';
import type { MetricSample } from '@hyperion/shared';

/**
 * Persistance durable (optionnelle) derrière le ring buffer.
 *
 * Activée via `HYPERION_DB=/chemin/hyperion.db` (ou `:memory:`). Quand elle est
 * présente, l'historique long terme est servi depuis SQLite ; sinon le serveur
 * reste 100 % en mémoire (démo zéro-config). Même API de lecture que le ring buffer.
 */
export class SqliteStore {
  private readonly db: Database.Database;
  private readonly insertStmt: Database.Statement;
  private readonly historyStmt: Database.Statement;

  constructor(path: string) {
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS samples (
        host_id    TEXT    NOT NULL,
        ts         INTEGER NOT NULL,
        cpu        REAL    NOT NULL,
        mem_used   INTEGER NOT NULL,
        mem_total  INTEGER NOT NULL,
        disk_used  INTEGER NOT NULL,
        disk_total INTEGER NOT NULL,
        net_rx     INTEGER NOT NULL,
        net_tx     INTEGER NOT NULL,
        temp       REAL    NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_samples_host_ts ON samples (host_id, ts);
    `);
    this.insertStmt = this.db.prepare(`
      INSERT INTO samples (host_id, ts, cpu, mem_used, mem_total, disk_used, disk_total, net_rx, net_tx, temp)
      VALUES (@hostId, @ts, @cpu, @memUsed, @memTotal, @diskUsed, @diskTotal, @netRxBps, @netTxBps, @tempC)
    `);
    this.historyStmt = this.db.prepare(`
      SELECT host_id AS hostId, ts, cpu, mem_used AS memUsed, mem_total AS memTotal,
             disk_used AS diskUsed, disk_total AS diskTotal, net_rx AS netRxBps,
             net_tx AS netTxBps, temp AS tempC
      FROM samples WHERE host_id = ? ORDER BY ts DESC LIMIT ?
    `);
  }

  /** Insère un lot d'échantillons dans une transaction (un tick = un lot). */
  insertMany(samples: MetricSample[]): void {
    const tx = this.db.transaction((rows: MetricSample[]) => {
      for (const r of rows) this.insertStmt.run(r);
    });
    tx(samples);
  }

  /** Les `points` échantillons les plus récents d'un hôte, en ordre chronologique. */
  history(hostId: string, points = 600): MetricSample[] {
    const rows = this.historyStmt.all(hostId, points) as MetricSample[];
    return rows.reverse();
  }

  close(): void {
    this.db.close();
  }
}
