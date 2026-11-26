/**
 * Lecture sûre du paramètre `points` d'une requête d'historique.
 *
 * Absent ou non numérique → valeur par défaut ; sinon entier borné à [1, max].
 * Sans ce bornage, une valeur négative faisait boucler le downsampling à l'infini.
 */
export function parsePoints(raw: string | undefined, def: number, max: number): number {
  if (raw === undefined || raw.trim() === '') return def;
  const n = Number(raw);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(1, Math.floor(n)));
}
