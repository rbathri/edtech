import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { latestSwot } from '@/lib/assessment';
import { getStudent } from '@/lib/students';
import { loadPack } from '@/lib/curriculum';
import { ReviewForm } from './ReviewForm';

export const dynamic = 'force-dynamic';
const Q = [
  { k: 'S', name: 'Strengths', c: 'var(--ok)' }, { k: 'W', name: 'Weaknesses', c: 'var(--blue)' },
  { k: 'O', name: 'Opportunities', c: 'var(--amb)' }, { k: 'T', name: 'Threats', c: 'var(--pen)' },
] as const;

export default async function SwotPage() {
  const userId = await requireUserId();
  const sw = await latestSwot(db(), userId);
  if (!sw) redirect('/assessment');
  const s = (await getStudent(db(), userId))!;
  const { pack } = await loadPack(db(), s.packId);
  const exam = pack.exams.find(e => e.id === s.examId)!;
  return (
    <>
      <h1>Your SWOT for {exam.name}</h1>
      <p className="mute">Mastery is how far you are toward the depth {exam.name} needs (level {exam.targetLevel}, {pack.levels[exam.targetLevel - 1].label}). Each sub-topic is placed by fixed rules on mastery and how much the exam tests it.</p>
      <div className="quad">
        {Q.map(q => {
          const rows = sw.rows.filter(r => r.quadrant === q.k);
          return (
            <div key={q.k} className="panel" style={{ ['--c' as string]: q.c }}>
              <h3>{q.name}</h3>
              {rows.length ? <ul>{rows.map(r => <li key={r.subTopicId}><span>{r.name}<br /><span className="small mute">{r.why}</span></span><b>{r.mastery}%</b></li>)}</ul> : <p className="small mute">None</p>}
            </div>
          );
        })}
      </div>
      {sw.flags.length > 0 && (<><h2>Habits that cost marks</h2><ul>{sw.flags.map(f => <li key={f.kind}><b>{f.kind}:</b> {f.text}</li>)}</ul></>)}
      {sw.lockedAt ? <p><a className="pri" href="/plan">See my study plan</a></p> : (
        <>
          <h2>Does this look right?</h2>
          <p className="mute">If a result looks wrong, say so and rate yourself. Your plan takes this into account.</p>
          <ReviewForm rows={sw.rows.map(r => ({ id: r.subTopicId, name: r.name, mastery: r.mastery }))} />
        </>
      )}
    </>
  );
}
