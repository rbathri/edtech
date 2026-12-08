import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { noteFor } from '@/lib/progress';
import { getLesson, loadPack } from '@/lib/curriculum';
import { getStudent } from '@/lib/students';
import { subsForExam } from '@edtech/engine';
import { LessonBody } from '../../LessonPage';
import { lessonLevels } from '../../levels';

export const dynamic = 'force-dynamic';

/** Any lesson of a sub-topic in the student's exam, for revision or reading ahead. */
export default async function LessonAt({ params }: { params: Promise<{ sub: string; level: string }> }) {
  const userId = await requireUserId();
  const st = await getStudent(db(), userId);
  if (!st) redirect('/onboarding');
  const { sub: raw, level: lv } = await params;
  const sub = decodeURIComponent(raw), level = Number(lv);
  const { pack, allItems, notes } = await loadPack(db(), st.packId);
  if (!subsForExam(pack, st.examId).some(s => s.id === sub) || !Number.isInteger(level)) notFound();
  const lesson = await getLesson(db(), sub, level);
  if (!lesson && !noteFor(notes, sub, level)) notFound();
  return <LessonBody lesson={lesson} note={noteFor(notes, sub, level)} pack={pack} items={allItems} subTopicId={sub} level={level}
    levels={await lessonLevels(sub, pack, st.examId)}><p><a className="ghost" href="/plan">Back to the plan</a></p></LessonBody>;
}
