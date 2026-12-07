'use client';
// A full lesson: sections with diagrams, worked examples revealed step by step, key notes, applications and mistakes.
// "Listen" reads it aloud like a teacher with the browser's own speech voices (free, works offline on most phones),
// preferring an Indian English voice, and highlights the part being explained.
import { useEffect, useMemo, useRef, useState } from 'react';
import { narration, type Lesson } from '@/lib/lesson';
import { Diagram } from './Diagram';

type Voice = { name: string; lang: string; v: SpeechSynthesisVoice };
const rankVoice = (v: SpeechSynthesisVoice) => (v.lang === 'en-IN' ? 0 : v.lang === 'hi-IN' ? 1 : v.lang.startsWith('en-GB') ? 2 : v.lang.startsWith('en') ? 3 : 9);

/** Splits a cue into sentences short enough that no browser cuts the speech off. */
function chunks(text: string): string[] {
  const parts = text.match(/[^.!?]+[.!?]*/g) ?? [text], out: string[] = [];
  for (const p of parts.map(x => x.trim()).filter(Boolean)) {
    if (out.length && (out[out.length - 1] + ' ' + p).length < 180) out[out.length - 1] += ' ' + p; else out.push(p);
  }
  return out;
}

export default function LessonView({ lesson, stepLabel }: { lesson: Lesson; stepLabel?: string }) {
  const cues = useMemo(() => narration(lesson), [lesson]);
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voice, setVoice] = useState('');
  const [rate, setRate] = useState(0.95);
  const [state, setState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [active, setActive] = useState<string | null>(null);
  const [shown, setShown] = useState<Record<number, number>>({});
  const run = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    setSupported(true);
    const load = () => {
      const vs = window.speechSynthesis.getVoices().filter(v => rankVoice(v) < 9).sort((a, b) => rankVoice(a) - rankVoice(b))
        .map(v => ({ name: v.name, lang: v.lang, v }));
      setVoices(vs);
      setVoice(cur => cur || localStorage.getItem('lessonVoice') || vs[0]?.name || '');
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    const r = Number(localStorage.getItem('lessonRate'));
    if (r) setRate(r);
    return () => { window.speechSynthesis.removeEventListener('voiceschanged', load); window.speechSynthesis.cancel(); };
  }, []);

  useEffect(() => {
    if (!active) return;
    document.getElementById(`blk-${active}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const m = active.match(/^e(\d+)(?:s(\d+)|a)$/);
    if (m) { const i = Number(m[1]), upto = m[2] !== undefined ? Number(m[2]) + 1 : lesson.examples[i].steps.length + 1; setShown(s => ({ ...s, [i]: Math.max(s[i] ?? 0, upto) })); }
  }, [active, lesson.examples]);

  function play(from = 0) {
    const ss = window.speechSynthesis;
    ss.cancel();
    const my = ++run.current, v = voices.find(x => x.name === voice)?.v;
    const queue = cues.slice(from).flatMap(c => chunks(c.text).map(t => ({ id: c.id, t })));
    let k = 0;
    const next = () => {
      if (run.current !== my) return;
      if (k >= queue.length) { setState('idle'); setActive(null); return; }
      const { id, t } = queue[k++];
      const u = new SpeechSynthesisUtterance(t);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-IN';
      u.rate = rate;
      u.onstart = () => run.current === my && setActive(id);
      u.onend = next;
      u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') next(); };
      ss.speak(u);
    };
    setState('playing');
    next();
  }
  const playFrom = (id: string) => play(Math.max(0, cues.findIndex(c => c.id === id)));
  function pause() { window.speechSynthesis.pause(); setState('paused'); }
  function resume() { window.speechSynthesis.resume(); setState('playing'); }
  function stop() { run.current++; window.speechSynthesis.cancel(); setState('idle'); setActive(null); }

  const on = (id: string) => (active === id || active?.startsWith(id + 'd') ? ' speaking' : '');
  const Ear = ({ id }: { id: string }) => supported ? <button type="button" className="ear" onClick={() => playFrom(id)} aria-label="Listen from here" title="Listen from here">🔊</button> : null;

  return (
    <article className="lesson">
      <div className="narrator" role="group" aria-label="Teacher audio">
        {!supported ? <span className="small mute">Audio needs a browser with speech (Chrome, Safari or Edge).</span> : <>
          {state === 'idle' && <button type="button" className="pri" onClick={() => play(0)}>▶ Listen to the teacher</button>}
          {state === 'playing' && <button type="button" className="pri" onClick={pause}>❚❚ Pause</button>}
          {state === 'paused' && <button type="button" className="pri" onClick={resume}>▶ Resume</button>}
          {state !== 'idle' && <button type="button" className="ghost" onClick={stop}>■ Stop</button>}
          <select aria-label="Speed" value={rate} onChange={e => { const r = Number(e.target.value); setRate(r); localStorage.setItem('lessonRate', String(r)); }}>
            {[0.8, 0.95, 1.1, 1.25].map(r => <option key={r} value={r}>{r === 0.95 ? 'Normal' : r < 0.95 ? 'Slow' : r === 1.1 ? 'Fast' : 'Faster'}</option>)}
          </select>
          {voices.length > 1 && <select aria-label="Voice" value={voice} onChange={e => { setVoice(e.target.value); localStorage.setItem('lessonVoice', e.target.value); }}>
            {voices.map(v => <option key={v.name} value={v.name}>{v.name.replace(/^(Microsoft|Google) /, '')} ({v.lang})</option>)}
          </select>}
        </>}
      </div>

      <header id="blk-intro" className={'blk' + on('intro')}>
        {stepLabel && <p className="small mute" style={{ margin: 0 }}>{stepLabel}</p>}
        <h1 style={{ marginTop: 4 }}>{lesson.title} <Ear id="intro" /></h1>
        <p className="lead">{lesson.intro}</p>
      </header>

      {lesson.sections.map((s, i) => (
        <section key={i} id={`blk-s${i}`} className={'blk' + on(`s${i}`)}>
          <h2>{s.heading} <Ear id={`s${i}`} /></h2>
          {s.body.map((p, k) => <p key={k}>{p}</p>)}
          {s.diagram && <div id={`blk-s${i}d`}><Diagram d={s.diagram} /></div>}
        </section>
      ))}

      <h2 className="part">Worked examples</h2>
      {lesson.examples.map((e, i) => {
        const n = shown[i] ?? 0, total = e.steps.length;
        return (
          <section key={i} id={`blk-e${i}`} className={'blk example' + (active?.startsWith(`e${i}`) ? ' speaking' : '')}>
            <h3>Example {i + 1}{e.title ? `: ${e.title}` : ''} <Ear id={`e${i}`} /></h3>
            <p className="problem">{e.problem}</p>
            {e.diagram && <div id={`blk-e${i}d`}><Diagram d={e.diagram} /></div>}
            <ol className="steps">
              {e.steps.slice(0, n).map((st, k) => <li key={k} id={`blk-e${i}s${k}`} className={active === `e${i}s${k}` ? 'now' : ''}>{st}</li>)}
            </ol>
            {n > total
              ? <p id={`blk-e${i}a`} className="answer"><b>Answer:</b> {e.answer}</p>
              : <div className="acts">
                  <button type="button" className="ghost" onClick={() => setShown(s => ({ ...s, [i]: n + 1 }))}>{n === 0 ? 'Show step 1' : n < total ? `Show step ${n + 1}` : 'Show the answer'}</button>
                  {n < total && <button type="button" className="ghost" onClick={() => setShown(s => ({ ...s, [i]: total + 1 }))}>Show full solution</button>}
                </div>}
          </section>
        );
      })}

      <section id="blk-keys" className={'blk keys' + on('keys')}>
        <h2>Key notes <Ear id="keys" /></h2>
        <ul>{lesson.keyNotes.map((k, i) => <li key={i}>{k}</li>)}</ul>
      </section>
      <section id="blk-apps" className={'blk' + on('apps')}>
        <h2>Where the idea is used <Ear id="apps" /></h2>
        <div className="apps">{lesson.applications.map((a, i) => <div key={i} className="app"><b>{a.title}</b><p>{a.text}</p></div>)}</div>
      </section>
      {!!lesson.mistakes?.length && (
        <section id="blk-mistakes" className={'blk mistakes' + on('mistakes')}>
          <h2>Common mistakes <Ear id="mistakes" /></h2>
          <ul>{lesson.mistakes.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </section>
      )}
    </article>
  );
}
