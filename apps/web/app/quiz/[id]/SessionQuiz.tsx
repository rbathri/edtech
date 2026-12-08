'use client';
import { MathText } from '@/components/MathText';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { Confidence } from '@edtech/engine';
import type { SessionView } from '@/lib/progress';
import { sessionStateAction, sessionAnswerAction, finishSessionAction } from '../../actions';

type Result = { correct: boolean | null; answerIndex?: number; solution?: string };

export function SessionQuiz({ initial }: { initial: SessionView }) {
  const [v, setV] = useState(initial);
  const [picked, setPicked] = useState<number | null>(null);
  const [conf, setConf] = useState<Confidence | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [left, setLeft] = useState(initial.secondsLeft);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t0 = useRef(Date.now()), finishing = useRef(false);

  const finish = () => { if (finishing.current) return; finishing.current = true; start(() => finishSessionAction(v.id)); };
  useEffect(() => {
    if (left == null) return;
    if (left <= 0) { finish(); return; }
    const t = setTimeout(() => setLeft(l => (l == null ? l : l - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => start(async () => {
    const n = await sessionStateAction(v.id);
    if (!n) return;
    if (!n.question) { finish(); return; }
    setV(n); setPicked(null); setConf(null); setResult(null); t0.current = Date.now();
  });

  const submit = () => start(async () => {
    if (!v.question || picked == null || !conf) return;
    try {
      const r = await sessionAnswerAction(v.id, v.question.itemId, picked, conf, (Date.now() - t0.current) / 1000);
      if (v.feedback) setResult(r); else reload();
    } catch { setError('Could not save your answer. Reload the page to carry on.'); }
  });

  const q = v.question;
  if (error) return <div className="panel"><p className="err">{error}</p></div>;
  if (!q) return <div className="panel"><p>Scoring…</p></div>;
  const mmss = left == null ? null : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`;
  return (
    <div className="panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }} className="small mute">
        <span>Question {v.answered + 1} of {v.total}</span>{mmss && <b>{mmss}</b>}
      </div>
      <div className="bar" style={{ margin: '8px 0 12px' }}><i style={{ width: `${Math.round((100 * v.answered) / v.total)}%` }} /></div>
      <p className="small mute">{q.subTopic} · level {q.level}{q.tier && <> · <span className="chip">{q.tier}</span></>}</p>
      {q.asked && <p className="small"><span className="chip">Asked in {q.asked}</span></p>}
      <MathText as="p" style={{ fontSize: 18 }} text={q.stem} />
      <div className="opts">
        {q.options.map((o, i) => {
          const cls = result && result.answerIndex != null ? (i === result.answerIndex ? 'right' : i === picked ? 'wrong' : '') : i === picked ? 'sel' : '';
          return <button key={i} className={cls} disabled={!!result || pending} onClick={() => setPicked(i)}><b>{'ABCD'[i]}.</b> <MathText text={o} /></button>;
        })}
      </div>
      {!result && (
        <div className="conf"><span className="small mute">How sure are you?</span>
          {(['sure', 'unsure', 'guess'] as const).map(c => <button key={c} className={conf === c ? 'sel' : ''} onClick={() => setConf(c)}>{c[0].toUpperCase() + c.slice(1)}</button>)}
        </div>
      )}
      {result && result.answerIndex != null && <div className="sol"><b>{result.correct ? 'Correct.' : `Not quite. The answer is ${'ABCD'[result.answerIndex]}.`}</b> <MathText text={result.solution ?? ''} /></div>}
      <div className="acts">
        {result ? <button className="pri" onClick={reload} disabled={pending}>{v.answered + 1 >= v.total ? 'See result' : 'Next'}</button>
          : <button className="pri" onClick={submit} disabled={pending || picked == null || !conf}>{v.feedback ? 'Check' : 'Next'}</button>}
        <button className="ghost" onClick={finish} disabled={pending}>Stop and score</button>
      </div>
    </div>
  );
}
