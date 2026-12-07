import { redirect } from 'next/navigation';
import { currentUserId } from '@/lib/session';
import { db } from '@/lib/db';
import { nextStep } from '@/lib/nav';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const userId = await currentUserId();
  if (userId) redirect(await nextStep(db(), userId));
  return (
    <>
      <h1>Climb Sets, Relations and Functions one level at a time</h1>
      <p className="mute">From Class 6 basics to JEE Advanced. Take a short adaptive test, see your strengths and weak spots, and get a study plan to your exam date.</p>
      <p><a className="pri" href="/login">Start with your mobile number</a></p>
    </>
  );
}
