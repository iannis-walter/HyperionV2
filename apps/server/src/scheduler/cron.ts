/**
 * Parseur/matcheur cron maison (zéro dépendance), testable.
 *
 * Champs : `[sec] min hour dom mon dow`
 *  - 5 champs → standard (secondes = 0) ;
 *  - 6 champs → avec secondes (utile pour des démos rapides : `*​/10 * * * * *`).
 * Chaque champ accepte `*`, `*​/n`, `a-b`, des listes `a,b,c` et des valeurs simples.
 */

export interface CronFields {
  sec: number[];
  min: number[];
  hour: number[];
  dom: number[];
  mon: number[];
  dow: number[];
}

const RANGES: Record<keyof CronFields, [number, number]> = {
  sec: [0, 59],
  min: [0, 59],
  hour: [0, 23],
  dom: [1, 31],
  mon: [1, 12],
  dow: [0, 6],
};

function parseField(field: string, [lo, hi]: [number, number]): number[] {
  const out = new Set<number>();
  for (const part of field.split(',')) {
    const [rangePart, stepStr] = part.split('/');
    const step = stepStr ? Number(stepStr) : 1;
    if (!Number.isInteger(step) || step < 1) throw new Error(`pas invalide: ${part}`);

    let start = lo;
    let end = hi;
    if (rangePart !== '*') {
      const [a, b] = rangePart.split('-');
      start = Number(a);
      end = b !== undefined ? Number(b) : a !== undefined && !stepStr ? Number(a) : hi;
      if (!Number.isInteger(start) || !Number.isInteger(end)) throw new Error(`champ invalide: ${part}`);
    }
    for (let v = start; v <= end; v += step) {
      if (v < lo || v > hi) throw new Error(`hors plage: ${v}`);
      out.add(v);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export function parseCron(expr: string): CronFields {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5 && parts.length !== 6) {
    throw new Error(`expression cron invalide (5 ou 6 champs attendus): "${expr}"`);
  }
  const withSec = parts.length === 6;
  const [sec, min, hour, dom, mon, dow] = withSec ? parts : ['0', ...parts];
  return {
    sec: parseField(sec, RANGES.sec),
    min: parseField(min, RANGES.min),
    hour: parseField(hour, RANGES.hour),
    dom: parseField(dom, RANGES.dom),
    mon: parseField(mon, RANGES.mon),
    dow: parseField(dow, RANGES.dow),
  };
}

/** L'instant `date` satisfait-il l'expression ? */
export function cronMatch(fields: CronFields, date: Date): boolean {
  return (
    fields.sec.includes(date.getSeconds()) &&
    fields.min.includes(date.getMinutes()) &&
    fields.hour.includes(date.getHours()) &&
    fields.mon.includes(date.getMonth() + 1) &&
    fields.dom.includes(date.getDate()) &&
    fields.dow.includes(date.getDay())
  );
}

/** Valide une expression sans lever (pour l'API). */
export function isValidCron(expr: string): boolean {
  try {
    parseCron(expr);
    return true;
  } catch {
    return false;
  }
}
