import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { loadPack, DEFAULT_PACK } from '@/lib/curriculum';
import { getStudent } from '@/lib/students';
import { OnboardingForm } from './OnboardingForm';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const userId = await requireUserId();
  const { pack } = await loadPack(db(), DEFAULT_PACK);
  const s = await getStudent(db(), userId);
  const exams = pack.exams.map(e => ({ id: e.id, name: e.name, level: e.targetLevel, label: pack.levels[e.targetLevel - 1]?.label ?? '' }));
  return (
    <>
      <h1>About you</h1>
      <p className="mute">This sets your starting level and your target. You can change it later.</p>
      <OnboardingForm classes={Object.keys(pack.classStartLevel)} exams={exams} initial={s ? {
        name: s.name, className: s.className, board: s.board ?? '', city: s.city ?? '', examId: s.examId, examDate: s.examDate,
        weekdayHours: s.weekdayHours, weekendHours: s.weekendHours, parentName: s.parentName ?? '',
      } : undefined} />
    </>
  );
}
