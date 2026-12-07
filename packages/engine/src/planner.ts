import type { ExamBlueprint, Level, StudentContext, SubTopic } from './types.js';
import type { SwotRow } from './swot.js';

export const BUFFER = 0.85;          // keep 15% of the student's hours free
export const GATE_PASS_PCT = 75;     // level mock score needed to confirm a level

export interface Rung { subTopicId: string; level: number; hours: number; startWeek?: number; endWeek?: number | null; fits?: boolean }
export interface Week { index: number; start: string; revision: boolean; items: { subTopicId: string; level: number; hours: number }[] }
export interface Gate { level: number; fits: boolean; week: number | null; date: string | null }
export interface Plan { rungs: Rung[]; weeks: Week[]; gates: Gate[]; learnWeeks: number; revisionWeeks: number; totalHours: number; weeklyHours: number; fits: boolean; neededWeeklyHours: number }

const DAY = 864e5;
const toDate = (s: string) => new Date(s + 'T00:00:00Z');
export const addDays = (s: string, n: number) => new Date(toDate(s).getTime() + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY);

/**
 * Level-by-level plan: every sub-topic climbs one level (a "rung") before the next level starts,
 * weakest and highest-weight first, prerequisites before dependants, last ~20% of weeks for revision.
 */
export function buildPlan(
  subs: SubTopic[], exam: ExamBlueprint, ctx: StudentContext, baseTheta: Record<string, number>, swotRows: SwotRow[], start: string,
  levels: Level[] = [],
): Plan {
  const factor = (L: number) => levels.find(l => l.level === L)?.hoursFactor ?? 1;
  const T = exam.targetLevel, w = exam.weights;
  const days = Math.max(1, daysBetween(start, ctx.examDate)), weeks = Math.max(1, Math.ceil(days / 7));
  const weeklyHours = 5 * ctx.weekdayHours + 2 * ctx.weekendHours, cap = weeklyHours * BUFFER * 0.8;
  const revisionWeeks = weeks >= 6 ? Math.max(2, Math.round(weeks * 0.2)) : weeks >= 3 ? 1 : 0, learnWeeks = weeks - revisionWeeks;
  const q = Object.fromEntries(swotRows.map(r => [r.subTopicId, r]));
  const rank = { T: 0, W: 1, O: 2, S: 3 } as const;

  const rungs: Rung[] = [];
  for (const s of subs) {
    const t = baseTheta[s.id] ?? 0, L0 = Math.max(Math.floor(t) + 1, s.minLevel);
    for (let L = L0; L <= Math.min(T, s.maxLevel ?? T); L++) {
      const frac = L === L0 ? Math.min(1.5, L - t) : 1, cov = ctx.review?.[s.id]?.covered ? 0.6 : 1;
      const h = 1.5 * s.hoursPerLevel * (0.7 + 0.15 * (w[s.id] ?? 1)) * factor(L) * frac * cov;
      rungs.push({ subTopicId: s.id, level: L, hours: Math.max(0.5, +h.toFixed(1)) });
    }
  }
  const key = (r: Rung) => {
    const x = q[r.subTopicId] ?? { quadrant: 'S', mastery: 100 };
    return ctx.planMode === 'weight' ? [r.level, -(w[r.subTopicId] ?? 1), x.mastery] : [r.level, rank[x.quadrant as keyof typeof rank], x.mastery];
  };
  rungs.sort((a, b) => { const A = key(a), B = key(b); for (let i = 0; i < 3; i++) if (A[i] !== B[i]) return A[i] - B[i]; return 0; });
  // within a level, move prerequisites ahead of the sub-topics that need them
  const pre = Object.fromEntries(subs.map(s => [s.id, s.prerequisites]));
  for (let pass = 0; pass < 4; pass++)
    for (let i = 0; i < rungs.length; i++)
      for (let j = i + 1; j < rungs.length && rungs[j].level === rungs[i].level; j++)
        if (pre[rungs[i].subTopicId]?.includes(rungs[j].subTopicId)) { const [x] = rungs.splice(j, 1); rungs.splice(i, 0, x); i++; }

  const W: Week[] = Array.from({ length: weeks }, (_, i) => ({ index: i, start: addDays(start, i * 7), revision: i >= learnWeeks, items: [] }));
  let wi = 0, left = cap;
  for (const r of rungs) {
    let need = r.hours; r.startWeek = wi;
    while (need > 0.01 && wi < learnWeeks) {
      const take = Math.min(need, left);
      W[wi].items.push({ subTopicId: r.subTopicId, level: r.level, hours: +take.toFixed(1) });
      need -= take; left -= take;
      if (left <= 0.01) { wi++; left = cap; }
    }
    r.fits = need <= 0.01; r.endWeek = r.fits ? (left === cap ? wi - 1 : wi) : null;
  }
  const totalHours = rungs.reduce((a, r) => a + r.hours, 0);
  const gates: Gate[] = [];
  const gateLevels = [...new Set(rungs.map(r => r.level))].sort((a, b) => a - b);
  for (const L of gateLevels) {
    const rs = rungs.filter(r => r.level === L), fits = rs.every(r => r.fits);
    const week = fits ? Math.max(...rs.map(r => r.endWeek ?? 0)) : null;
    gates.push({ level: L, fits, week, date: week == null ? null : addDays(start, week * 7 + 6) });
  }
  return {
    rungs, weeks: W, gates, learnWeeks, revisionWeeks, totalHours, weeklyHours,
    fits: rungs.every(r => r.fits), neededWeeklyHours: learnWeeks > 0 ? totalHours / (learnWeeks * BUFFER * 0.8) : Infinity,
  };
}

/** Spaced revision: rungs finished 1, 7 or 30 days ago come back today. */
export function revisionDue(done: Record<string, string>, today: string): string[] {
  return Object.entries(done).filter(([, d]) => [1, 7, 30].includes(daysBetween(d, today))).map(([k]) => k);
}

export const gatePassed = (scorePct: number) => scorePct >= GATE_PASS_PCT;
