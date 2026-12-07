import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { sessionView, sessionResult } from '@/lib/progress';
import { SessionQuiz } from './SessionQuiz';
import { FlagForm } from './FlagForm';

export const dynamic = 'force-dynamic';

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  const v = await sessionView(db(), userId, id);
  if (!v) notFound();
  if (!v.finished) return (<><h1>{v.title}</h1><SessionQuiz initial={v} /></>);
  const r = (await sessionResult(db(), userId, id))!;
  const back = ['practice', 'revise', 'step_test'].includes(r.purpose) ? '/today' : '/mocks';
  const reviewOpen = r.review.some(x => !x.correct);
  return (
    <div className="stack">
      <h1>{r.title}</h1>
      <div className="panel">
        <p className="big" style={{ margin: 0, color: r.passed === false ? 'var(--pen)' : r.passed ? 'var(--ok)' : undefined }}>{r.score}%{r.passed != null && (r.passed ? ': passed' : ': not yet')}</p>
        <p className="mute small">{r.answered} of {r.total} answered</p>
        <p>{r.message}</p>
        <p><a className="pri" href={back}>Continue</a></p>
      </div>
      <details className="panel" open={reviewOpen}>
        <summary><b>Review answers and solutions</b></summary>
        {r.review.map((x, i) => (
          <div key={i} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
            <p style={{ margin: '0 0 4px' }}><b>{i + 1}.</b> {x.stem}</p>
            <p className="small" style={{ margin: 0 }}>
              Your answer: {x.picked == null ? 'not answered' : `${'ABCD'[x.picked]}. ${x.options[x.picked]}`}{' '}
              {x.correct ? <span className="chip g">correct</span> : <span className="chip r">answer {'ABCD'[x.answerIndex]}. {x.options[x.answerIndex]}</span>}
            </p>
            <p className="small mute" style={{ margin: '4px 0 0' }}>{x.solution}</p>
            {x.picked != null && <FlagForm itemId={x.id} />}
          </div>
        ))}
      </details>
    </div>
  );
}
