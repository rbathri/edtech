import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { nextStep } from '@/lib/nav';
import { today } from '@/lib/progress';
import { startSessionAction, learnedAction, rateStepAction } from '../actions';
import { stepToRate } from '@/lib/feedback';

export const dynamic = 'force-dynamic';
const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}` : `${m} min`);
const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export default async function Today({ searchParams }: { searchParams: Promise<{ learn?: string }> }) {
  const userId = await requireUserId();
  const step = await nextStep(db(), userId);
  if (step !== '/today') redirect(step);
  const t = await today(db(), userId);
  if (!t) redirect('/swot');
  const { learn } = await searchParams;
  const toRate = await stepToRate(db(), userId);
  if (!t.focus) return (
    <div className="panel">
      <h1>Every level step to {t.examName} depth is done</h1>
      <p>Keep sharp with full mocks until the exam.</p>
      <p><a className="pri" href="/mocks">Go to mock tests</a></p>
    </div>
  );
  const f = t.focus;
  const chip = t.stepsAhead > 0 ? ['g', `Ahead of plan by ${t.stepsAhead} step${t.stepsAhead > 1 ? 's' : ''}`]
    : t.stepsAhead < 0 ? ['r', `Behind plan by ${-t.stepsAhead} step${t.stepsAhead < -1 ? 's' : ''}. The spare time in your plan covers this`] : ['a', 'On plan'];
  const purpose = { practice: 'practice', test: 'step_test', revise: 'revise' } as const;
  return (
    <div className="stack">
      <div>
        <h1>Today: {f.name}, level {f.level}</h1>
        <p className="mute">{fmt(t.date)} · {hm(t.minutes)} planned · {f.levelLabel} depth <span className={`chip ${chip[0]}`}>{chip[1]}</span></p>
      </div>
      {toRate && (
        <form action={rateStepAction} className="panel" style={{ borderColor: 'var(--brand)' }}>
          <input type="hidden" name="sub" value={toRate.subTopicId} /><input type="hidden" name="level" value={toRate.level} />
          <p style={{ marginTop: 0 }}><b>Step cleared: {toRate.name}, level {toRate.level}.</b> How good were the notes and questions for this step?</p>
          <div className="conf">{[1, 2, 3, 4, 5].map(n => <button key={n} name="rating" value={n} aria-label={`${n} out of 5`}>{'★'.repeat(n)}</button>)}</div>
          <input name="comment" placeholder="What would make it better? (optional)" maxLength={500} style={{ marginTop: 10 }} />
        </form>
      )}
      <ul className="tasks">
        {t.tasks.map(k => (
          <li key={k.kind} className={k.done ? 'done' : ''}>
            <span className="tick">{k.done ? '✓' : ''}</span>
            <div><b>{{ learn: 'Learn', practice: 'Practise', test: 'Step test', revise: 'Revise' }[k.kind]}</b> <span className="small mute">· {hm(k.minutes)}</span><small>{k.text}</small></div>
            {k.kind === 'learn'
              ? <a className={k.done ? "ghost" : "pri"} href="/today?learn=1#learn">{k.done ? 'Again' : 'Start'}</a>
              : <form action={startSessionAction}><input type="hidden" name="purpose" value={purpose[k.kind]} /><button className={k.done ? 'ghost' : 'pri'}>{k.done ? 'Again' : 'Start'}</button></form>}
          </li>
        ))}
      </ul>
      {learn && t.note && (
        <div className="panel" id="learn">
          <h2 style={{ marginTop: 0 }}>{t.note.title}</h2>
          <ul>{t.note.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
          {t.note.example && <div className="formula"><b>Example.</b> {t.note.example}</div>}
          {t.example && (
            <>
              <h3>Worked example at level {f.level}</h3>
              <p style={{ fontSize: 18 }}>{t.example.stem}</p>
              <ol type="A">{t.example.options.map((o, i) => <li key={i}>{o}</li>)}</ol>
              <details className="sol"><summary>Show the answer</summary><p><b>Answer: {'ABCD'[t.example.answerIndex]}.</b> {t.example.solution}</p></details>
            </>
          )}
          <form action={learnedAction} className="acts"><button className="pri">Done learning</button></form>
        </div>
      )}
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>This step in the climb</h3>
        {Math.abs(t.stepsAhead) >= 3 && <p className="small note">You are {Math.abs(t.stepsAhead)} steps {t.stepsAhead > 0 ? 'ahead of' : 'behind'} the plan. <a href="/plan#rebuild">Rebuild it from your latest levels</a>.</p>}
        <p className="small">Step {t.stepIndex + 1} of {t.steps} on the way to {t.examName}. Next: {t.next ? `${t.next.name}, level ${t.next.level}` : 'full mocks'}.</p>
        <div className="bar"><i style={{ width: `${Math.round((100 * t.stepIndex) / Math.max(1, t.steps))}%` }} /></div>
      </div>
    </div>
  );
}
