import { mastery } from './ability.js';
import type { Ability, ExamBlueprint, Response, SubTopic } from './types.js';

export type Quadrant = 'S' | 'W' | 'O' | 'T';
export interface SwotRow { subTopicId: string; name: string; theta: number; mastery: number; weight: number; quadrant: Quadrant; why: string }

/** Mastery against the target level, crossed with exam weight. */
export function swot(subs: SubTopic[], ab: Record<string, Ability>, exam: ExamBlueprint): SwotRow[] {
  return subs.map(s => {
    const theta = ab[s.id]?.theta ?? 0, m = mastery(theta, Math.min(exam.targetLevel, s.maxLevel ?? exam.targetLevel)), wt = exam.weights[s.id] ?? 1;
    let quadrant: Quadrant, why: string;
    if (m >= 70) { quadrant = 'S'; why = '70% or more of target depth'; }
    else if (m < 50) {
      if (wt === 3) { quadrant = 'T'; why = 'Under 50% on a high-weightage sub-topic'; }
      else { quadrant = 'W'; why = 'Under 50%, lower weightage'; }
    } else { quadrant = 'O'; why = wt === 3 ? '50–70% on a high-weightage sub-topic: most marks per hour' : '50–70% and quick to close'; }
    return { subTopicId: s.id, name: s.name, theta, mastery: m, weight: wt, quadrant, why };
  });
}

/** Behaviour flags from the diagnostic. */
export function behaviourFlags(diag: Response[]): { kind: string; text: string }[] {
  if (!diag.length) return [];
  const out: { kind: string; text: string }[] = [];
  const wrong = diag.filter(r => !r.correct), wrongSure = wrong.filter(r => r.confidence === 'sure').length;
  if (wrong.length >= 3 && wrongSure / wrong.length >= 0.2)
    out.push({ kind: 'Overconfidence', text: `${Math.round((100 * wrongSure) / wrong.length)}% of wrong answers were marked "sure".` });
  const g = diag.filter(r => r.confidence === 'guess').length;
  if (g / diag.length > 0.25) out.push({ kind: 'Guessing', text: `${Math.round((100 * g) / diag.length)}% of answers were guesses.` });
  const avg = diag.reduce((a, r) => a + r.seconds, 0) / diag.length;
  if (avg > 100) out.push({ kind: 'Pace', text: `About ${Math.round(avg)} seconds per question.` });
  return out;
}

/** Student self-review nudges the estimate a quarter of the way toward their rating. */
export function effectiveTheta(theta: number, target: number, rating?: number): number {
  return rating ? theta + 0.25 * ((target * rating) / 5 - theta) : theta;
}
