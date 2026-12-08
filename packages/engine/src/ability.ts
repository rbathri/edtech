import type { Ability, Response } from './types.js';

// Level offset: a student at level L answers a level-L item about 85% of the time (prototype calibration).
export const MASTERY_OFFSET = 0.8;
const GRID = Array.from({ length: 201 }, (_, i) => i * 0.05); // 0 to 10 on the level scale (packs use up to 9 levels)

/** 3PL probability of a correct answer. */
export function pCorrect(theta: number, a: number, b: number, c: number): number {
  return c + (1 - c) / (1 + Math.exp(-a * (theta - b + MASTERY_OFFSET)));
}

/** Fisher information of a 3PL item at theta. */
export function information(theta: number, a: number, b: number, c: number): number {
  const p = pCorrect(theta, a, b, c), q = 1 - p;
  return (a * a * q * (p - c) ** 2) / (p * (1 - c) ** 2);
}

/**
 * Bayesian (grid) ability estimate for one sub-topic.
 * Prior: normal around the class start level. A correct guess counts half.
 */
export function estimateAbility(responses: Response[], priorMean: number, priorSd = 1.2): Ability {
  const lp = GRID.map(t => -((t - priorMean) ** 2) / (2 * priorSd * priorSd));
  for (const r of responses) {
    const w = r.confidence === 'guess' && r.correct ? 0.5 : 1;
    for (let i = 0; i < GRID.length; i++) {
      const p = pCorrect(GRID[i], r.a, r.b, r.c);
      lp[i] += w * Math.log(r.correct ? p : 1 - p);
    }
  }
  const mx = Math.max(...lp);
  let z = 0, m1 = 0, m2 = 0;
  lp.forEach((l, i) => { const p = Math.exp(l - mx); z += p; m1 += p * GRID[i]; m2 += p * GRID[i] ** 2; });
  const m = m1 / z;
  return { theta: m, sd: Math.sqrt(Math.max(0, m2 / z - m * m)), n: responses.length };
}

export function abilityBySubTopic(responses: Response[], subIds: string[], priorMean: number): Record<string, Ability> {
  return Object.fromEntries(subIds.map(id => [id, estimateAbility(responses.filter(r => r.subTopicId === id), priorMean)]));
}

/**
 * Mastery: how close the student is to the target depth. 100% at the target level, falling by
 * 10 points for every 0.35 level short, 0% at 3.5 levels short. So 70% (strength) is about one
 * level short and under 50% is more than 1.75 levels short.
 * It used to be theta / target, which put a student two levels short of JEE Main at 75%, so the SWOT
 * almost never showed weaknesses or threats.
 */
export const MASTERY_SPAN = 3.5;
export const mastery = (theta: number, target: number) =>
  Math.max(0, Math.min(100, Math.round(100 * (1 - (target - theta) / MASTERY_SPAN))));
