import type { Db } from './db';
import { getStudent } from './students';
import { hasFinishedDiagnostic, latestSwot } from './assessment';
import { activePlan } from './planning';

/** Where a signed-in student should be: the first step of the journey they haven't finished. */
export async function nextStep(q: Db, userId: string): Promise<'/onboarding' | '/assessment' | '/swot' | '/today'> {
  if (!(await getStudent(q, userId))) return '/onboarding';
  if (!(await hasFinishedDiagnostic(q, userId))) return '/assessment';
  const sw = await latestSwot(q, userId);
  if (!sw?.lockedAt || !(await activePlan(q, userId))) return '/swot';
  return '/today';
}
