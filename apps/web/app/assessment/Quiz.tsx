'use client';
import { MathText } from '@/components/MathText';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { Confidence } from '@edtech/engine';
import { getNextQuestionAction, submitAnswerAction, finishAssessmentAction } from '../actions';

type Q = { itemId: string; subTopic: string; level: number; stem: string; options: string[]; asked?: string };
type Result = { correct: boolean; answerIndex: number; solution: string };

export function Quiz() {
  const [q, setQ] = useState<Q | null | undefined>(undefined);
  const [progress, setProgress] = useState({ answered: 0, expected: 1 });
  const [picked, setPicked] = useState<number | null>(null);
  const [conf, setConf] = useState<Confidence | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t0 = useRef(Date.now());

  const load = () => start(async () => {
    try {
      const r = await getNextQuestionAction();
      setQ(r.question); setProgress(r.progress); setPicked(null); setConf(null); setResult(null); t0.current = Date.now();
    } catch { setError('Could not load the next question. Check your connection and try again.'); }
  });
  useEffect(load, []);

  const submit = () => start(async () => {
    if (!q || picked == null || !conf) return;
    try { setResult(await submitAnswerAction(q.itemId, picked, conf, (Date.now() - t0.current) / 1000)); }
    catch { setError('Could not save your answer. Try again.'); }
  });

  if (error) return <div className="panel"><p className="err">{error}</p><button className="ghost" onClick={() => { setError(null); load(); }}>Try again</button></div>;
  if (q === undefined) return <p className="mute">Loading…</p>;
  if (q === null) return (
    <div className="panel">
      <h2 style={{ marginTop: 0 }}>All done</h2>
      <p>You answered {progress.answered} questions. Your SWOT is ready.</p>
      <form action={finishAssessmentAction}><button className="pri">See my SWOT</button></form>
    </div>
  );
  const pct = Math.min(100, Math.round((100 * progress.answered) / progress.expected));
  return (
    <div className="panel">
      <div className="bar" aria-label={`${pct}% done`}><i style={{ width: pct + '%' }} /></div>
      <p className="small mute">Question {progress.answered + 1} · {q.subTopic} · level {q.level}</p>
      {q.asked && <p className="small"><span className="chip">Asked in {q.asked}</span></p>}
      <MathText as="p" style={{ fontSize: 18 }} text={q.stem} />
      <div className="opts">
        {q.options.map((o, i) => {
          const cls = result ? (i === result.answerIndex ? 'right' : i === picked ? 'wrong' : '') : i === picked ? 'sel' : '';
          return <button key={i} className={cls} disabled={!!result} onClick={() => setPicked(i)}><b>{'ABCD'[i]}.</b> <MathText text={o} /></button>;
        })}
      </div>
      {!result && (
        <div className="conf"><span className="small mute">How sure are you?</span>
          {(['sure', 'unsure', 'guess'] as const).map(c => <button key={c} className={conf === c ? 'sel' : ''} onClick={() => setConf(c)}>{c[0].toUpperCase() + c.slice(1)}</button>)}
        </div>
      )}
      {result && <p className={result.correct ? '' : 'err'}><b>{result.correct ? 'Correct.' : `Not quite. The answer is ${'ABCD'[result.answerIndex]}.`}</b> <span className="mute"><MathText text={result.solution ?? ''} /></span></p>}
      <p style={{ marginTop: 16 }}>
        {result ? <button className="pri" onClick={load} disabled={pending}>Next</button>
          : <button className="pri" onClick={submit} disabled={pending || picked == null || !conf}>Check</button>}
      </p>
    </div>
  );
}
