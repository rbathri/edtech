import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { getStudent } from '@/lib/students';
import { hasFinishedDiagnostic } from '@/lib/assessment';
import { Quiz } from './Quiz';

export const dynamic = 'force-dynamic';

export default async function AssessmentPage() {
  const userId = await requireUserId();
  if (!(await getStudent(db(), userId))) redirect('/onboarding');
  if (await hasFinishedDiagnostic(db(), userId)) redirect('/swot');
  return (
    <>
      <h1>Find your level</h1>
      <p className="mute">The questions get harder when you are right and easier when you are not, so everyone gets some wrong. For each answer, say how sure you are. It takes about 20 minutes, and you can stop and come back.</p>
      <Quiz />
    </>
  );
}
