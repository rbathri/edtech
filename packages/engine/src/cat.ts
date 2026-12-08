import { estimateAbility, information } from './ability.js';
import type { Item, Response, SubTopic } from './types.js';

export interface CatConfig { maxItemsPerSub: number; minItemsPerSub: number; stopSd: number; maxLevel: number; minTotal: number; maxTotal: number }
/**
 * Diagnostic length: at least 2 questions per sub-topic, at most 4, at least 10 in all (for exams with few
 * sub-topics) and never more than 30 in all.
 * Step tests and practice refine the estimate later, so the diagnostic only needs a rough start point.
 */
export const DEFAULT_CAT: CatConfig = { maxItemsPerSub: 4, minItemsPerSub: 2, stopSd: 0.6, maxLevel: 9, minTotal: 10, maxTotal: 30 };

/**
 * A question's family: its stem with the numbers, set contents and one-letter names blanked out.
 * The bank has many items built from one template (same wording, different numbers); in a short
 * diagnostic two of those read to a student as the same question asked twice.
 */
export function stemFamily(stem: string): string {
  return stem.toLowerCase()
    .replace(/\{[^{}]*\}/g, '{}')
    .replace(/[−-]?\d+(?:[.,/]\d+)*/g, '#')
    .replace(/(^|[^\p{L}])\p{L}(?=$|[^\p{L}])/gu, '$1v')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Roughly how many questions the diagnostic will ask, for the progress bar. */
export function expectedDiagnosticLength(subCount: number, cfg = DEFAULT_CAT): number {
  return Math.min(cfg.maxTotal, Math.max(cfg.minTotal, subCount * Math.ceil((cfg.minItemsPerSub + cfg.maxItemsPerSub) / 2)));
}

/**
 * Adaptive diagnostic: choose the next item.
 * Visits sub-topics in turn, skips ones that are already measured precisely,
 * and picks the approved item with most information at the current estimate.
 * Never repeats an item. Avoids items from a family (template) already asked in this diagnostic: a
 * sub-topic gets a repeat family only to reach its minimum, and is otherwise done when its families run out.
 */
export function nextDiagnosticItem(
  bank: Item[], subs: SubTopic[], responses: Response[], priorMean: number, targetLevel: number, cfg = DEFAULT_CAT,
): Item | null {
  if (responses.length >= cfg.maxTotal) return null;
  const seen = new Set(responses.map(r => r.itemId));
  const byId = new Map(bank.map(i => [i.id, i]));
  const seenFamilies = new Set(responses.map(r => byId.get(r.itemId)).filter((i): i is Item => !!i).map(i => stemFamily(i.stem)));
  const open = subs
    .map(s => {
      const rs = responses.filter(r => r.subTopicId === s.id);
      const ab = estimateAbility(rs, priorMean);
      const needs = rs.length < cfg.minItemsPerSub || (rs.length < cfg.maxItemsPerSub && (ab.sd > cfg.stopSd || responses.length < cfg.minTotal));
      return { s, n: rs.length, ab, needs };
    })
    .filter(x => x.needs)
    .sort((x, y) => x.n - y.n);
  for (const { s, ab, n } of open) {
    const cap = Math.min(cfg.maxLevel, targetLevel + 1, s.maxLevel ?? Infinity);
    const all = bank.filter(i => i.subTopicId === s.id && i.status === 'approved' && !seen.has(i.id) && i.b >= s.minLevel && i.b <= cap);
    const fresh = all.filter(i => !seenFamilies.has(stemFamily(i.stem)));
    // once a sub-topic has its minimum, only a new kind of question is worth asking there
    const pool = fresh.length ? fresh : n < cfg.minItemsPerSub ? all : [];
    if (!pool.length) continue;
    pool.sort((x, y) => information(ab.theta, y.a, y.b, y.c) - information(ab.theta, x.a, x.b, x.c));
    // pick randomly among the top 3 to limit item exposure
    return pool[Math.floor(Math.random() * Math.min(3, pool.length))];
  }
  return null;
}
