// The daily loop and the tests that move a student up the ladder. Pure functions: the app stores
// the results, this file decides what comes next.
import type { ExamBlueprint, Item, SubTopic } from './types.js';
import { BUFFER, GATE_PASS_PCT, addDays, daysBetween, type Plan, type Rung } from './planner.js';

export type TaskKind = 'learn' | 'practice' | 'test' | 'revise';
export const TASK_SHARE: Record<TaskKind, number> = { learn: 0.25, practice: 0.35, test: 0.25, revise: 0.15 };
export const STEP_PASS_PCT = GATE_PASS_PCT;

export const rungKey = (subTopicId: string, level: number) => `${subTopicId}:${level}`;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const isWeekend = (date: string) => [0, 6].includes(new Date(date + 'T00:00:00Z').getUTCDay());

/** Minutes the student planned for this date, after the 15% buffer. */
export function dailyMinutes(date: string, weekdayHours: number, weekendHours: number): number {
  return Math.round((isWeekend(date) ? weekendHours : weekdayHours) * 60 * BUFFER);
}

/**
 * A step is done when its step test was passed. The plan already leaves out steps the diagnostic showed
 * the student knows, so practice alone never moves the focus: the student always knows what the step test covers.
 * Pass theta only to also count steps the ability estimate has reached (used for replanning).
 */
export function rungDone(r: Rung, done: Record<string, string>, theta: Record<string, number> = {}): boolean {
  return !!done[rungKey(r.subTopicId, r.level)] || (theta[r.subTopicId] ?? 0) >= r.level;
}

export function focusRung(plan: Plan, done: Record<string, string>, theta: Record<string, number> = {}): Rung | null {
  return plan.rungs.find(r => !rungDone(r, done, theta)) ?? null;
}

/** Where the student is against the plan: positive = ahead by that many steps. */
export function planStatus(plan: Plan, start: string, today: string, focus: Rung | null): { week: number; stepsAhead: number } {
  const week = clamp(Math.floor(daysBetween(start, today) / 7), 0, Math.max(0, plan.weeks.length - 1));
  if (!focus) return { week, stepsAhead: 0 };
  const it = plan.weeks[week]?.items[0];
  const fi = plan.rungs.indexOf(focus);
  const pi = it ? plan.rungs.findIndex(r => r.subTopicId === it.subTopicId && r.level === it.level) : fi;
  return { week, stepsAhead: pi < 0 ? 0 : fi - pi };
}

/** Spaced revision: a step learned 1, 7 or 30 days ago comes back; otherwise the most recent one. */
export function revisionPick(done: Record<string, string>, today: string, focus: Rung | null, subs: SubTopic[]):
  { subTopicId: string; level: number; why: string } | null {
  const entries = Object.entries(done).map(([k, d]) => { const i = k.lastIndexOf(':'); return { subTopicId: k.slice(0, i), level: Number(k.slice(i + 1)), d }; });
  for (const gap of [1, 7, 30]) {
    const e = entries.find(x => x.d === addDays(today, -gap));
    if (e) return { subTopicId: e.subTopicId, level: e.level, why: `learned ${gap} day${gap > 1 ? 's' : ''} ago` };
  }
  const last = entries.sort((a, b) => (a.d < b.d ? 1 : -1))[0];
  if (last) return { subTopicId: last.subTopicId, level: last.level, why: 'your most recent step' };
  if (!focus) return null;
  const min = subs.find(s => s.id === focus.subTopicId)?.minLevel ?? 1;
  const level = Math.max(min, focus.level - 1);
  return { subTopicId: focus.subTopicId, level, why: level < focus.level ? 'the level below today’s step' : 'extra practice on today’s step' };
}

export interface Want { subTopicId: string; level: number }
const range = (s: SubTopic, top: number) => (L: number) => clamp(L, s.minLevel, Math.min(top, s.maxLevel ?? top));

/** 8 questions for a step test: one below, six at, one above the step's level. */
export function stepTestWants(s: SubTopic, L: number, top = 9): Want[] {
  const c = range(s, top);
  return [L - 1, L, L, L, L, L, L, L + 1].map(x => ({ subTopicId: s.id, level: c(x) }));
}
export const practiceWants = (s: SubTopic, L: number, n = 5): Want[] => Array.from({ length: n }, () => ({ subTopicId: s.id, level: L }));
/** 10 questions on one sub-topic around its next level. */
export function topicMockWants(s: SubTopic, L: number, top = 9): Want[] {
  const c = range(s, top);
  return [L - 1, L, L, L, L, L, L, L + 1, L + 1, L].map(x => ({ subTopicId: s.id, level: c(x) }));
}
/** Gate mock: 2 questions per sub-topic at the gate level (capped by each sub-topic's range). */
export function gateMockWants(subs: SubTopic[], L: number): Want[] {
  return subs.flatMap(s => [L, L].map(x => ({ subTopicId: s.id, level: range(s, 9)(x) })));
}
/** Full mock at target depth: per sub-topic, one at the target level and one just below. */
export function fullMockWants(subs: SubTopic[], exam: ExamBlueprint): Want[] {
  return subs.flatMap(s => [exam.targetLevel, exam.targetLevel - 1].map(x => ({ subTopicId: s.id, level: range(s, exam.targetLevel)(x) })));
}

/** Seeded random numbers, so a day's picks are stable when the page reloads. */
export function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/**
 * Picks one approved item per want: closest difficulty first, items the student has not seen before,
 * never the same item twice in one test. Falls back to seen items when the bank runs short.
 */
export function pickItems(bank: Item[], wants: Want[], seen: Set<string>, seed: string): Item[] {
  const r = rng(seed), used = new Set<string>(), out: Item[] = [];
  for (const w of wants) {
    const pool = bank.filter(i => i.subTopicId === w.subTopicId && i.status === 'approved' && !used.has(i.id));
    if (!pool.length) continue;
    const score = (i: Item) => Math.abs(i.b - w.level) + (seen.has(i.id) ? 3 : 0) + r() * 0.6;
    const best = pool.map(i => ({ i, s: score(i) })).sort((a, b) => a.s - b.s)[0].i;
    used.add(best.id); out.push(best);
  }
  // shuffle so the order does not give away the level
  for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; }
  return out;
}

/** Weighted overall level for the exam, from the ability per sub-topic. */
export function overallLevel(subs: SubTopic[], exam: ExamBlueprint, theta: Record<string, number>): number {
  let a = 0, b = 0;
  for (const s of subs) { const w = exam.weights[s.id] ?? 0; a += w * (theta[s.id] ?? 0); b += w; }
  return b ? a / b : 0;
}

export const stepPassed = (scorePct: number) => scorePct >= STEP_PASS_PCT;
