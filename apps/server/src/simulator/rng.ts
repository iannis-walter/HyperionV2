/**
 * PRNG déterministe (mulberry32) : avec une seed fixe, le scénario de démo est
 * 100 % reproductible — indispensable pour enregistrer une vidéo identique à chaque prise.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bruit centré sur 0 dans [-amp, +amp]. */
export function noise(rand: () => number, amp: number): number {
  return (rand() * 2 - 1) * amp;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
