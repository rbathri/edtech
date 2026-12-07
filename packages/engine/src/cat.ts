import { estimateAbility, information } from './ability.js';
import type { Item, Response, SubTopic } from './types.js';

export interface CatConfig { maxItemsPerSub: number; minItemsPerSub: number; stopSd: number; maxLevel: number }
export const DEFAULT_CAT: CatConfig = { maxItemsPerSub: 6, minItemsPerSub: 3, stopSd: 0.45, maxLevel: 9 };

/**
 * Adaptive diagnostic: choose the next item.
 * Visits sub-topics in turn, skips ones that are already measured precisely,
 * and picks the approved item with most information at the current estimate.
 */
export function nextDiagnosticItem(
  bank: Item[], subs: SubTopic[], responses: Response[], priorMean: number, targetLevel: number, cfg = DEFAULT_CAT,
): Item | null {
  const seen = new Set(responses.map(r => r.itemId));
  const open = subs
    .map(s => {
      const rs = responses.filter(r => r.subTopicId === s.id);
      const ab = estimateAbility(rs, priorMean);
      const needs = rs.length < cfg.minItemsPerSub || (rs.length < cfg.maxItemsPerSub && ab.sd > cfg.stopSd);
      return { s, n: rs.length, ab, needs };
    })
    .filter(x => x.needs)
    .sort((x, y) => x.n - y.n);
  for (const { s, ab } of open) {
    const cap = Math.min(cfg.maxLevel, targetLevel + 1, s.maxLevel ?? Infinity);
    const pool = bank.filter(i => i.subTopicId === s.id && i.status === 'approved' && !seen.has(i.id) && i.b >= s.minLevel && i.b <= cap);
    if (!pool.length) continue;
    pool.sort((x, y) => information(ab.theta, y.a, y.b, y.c) - information(ab.theta, x.a, x.b, x.c));
    // pick randomly among the top 3 to limit item exposure
    return pool[Math.floor(Math.random() * Math.min(3, pool.length))];
  }
  return null;
}
