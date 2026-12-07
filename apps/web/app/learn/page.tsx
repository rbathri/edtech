import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { nextStep } from '@/lib/nav';
import { today, noteFor } from '@/lib/progress';
import { getLesson, loadPack } from '@/lib/curriculum';
import { getStudent } from '@/lib/students';
import { learnedAction } from '../actions';
import { LessonBody } from './LessonPage';
import { lessonLevels } from './levels';

export const dynamic = 'force-dynamic';

/** Today's lesson: the step the student is climbing now. */
export default async function Learn() {
  const userId = await requireUserId();
  const step = await nextStep(db(), userId);
  if (step !== '/today') redirect(step);
  const t = await today(db(), userId);
  if (!t?.focus) redirect('/today');
  const st = (await getStudent(db(), userId))!;
  const { pack, allItems, notes } = await loadPack(db(), st.packId);
  const f = t.focus;
  const lesson = await getLesson(db(), f.subTopicId, f.level);
  return (
    <LessonBody lesson={lesson} note={noteFor(notes, f.subTopicId, f.level)} pack={pack} items={allItems} subTopicId={f.subTopicId} level={f.level}
      levels={await lessonLevels(f.subTopicId, pack, st.examId)}>
      <form action={learnedAction} className="panel">
        <p style={{ marginTop: 0 }}><b>Finished the lesson?</b> Mark it done, then practise 5 questions at level {f.level} and take the step test.</p>
        <button className="pri">Done learning</button> <a className="ghost" href="/today">Back to today</a>
      </form>
    </LessonBody>
  );
}
