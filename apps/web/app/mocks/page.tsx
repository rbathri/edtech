import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { getStudent } from '@/lib/students';
import { loadPack } from '@/lib/curriculum';
import { activePlan } from '@/lib/planning';
import { gatesPassed, latestTheta, rungsDone, testHistory, finalMockUnlocked, PURPOSE_NAME } from '@/lib/progress';
import { hasFinishedDiagnostic } from '@/lib/assessment';
import { examOf, focusRung, subsForExam, GATE_PASS_PCT } from '@edtech/engine';
import { startSessionAction } from '../actions';

export const dynamic = 'force-dynamic';
const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default async function Mocks() {
  const userId = await requireUserId();
  const st = await getStudent(db(), userId);
  if (!st) redirect('/onboarding');
  if (!(await hasFinishedDiagnostic(db(), userId))) redirect('/assessment');
  const { pack } = await loadPack(db(), st.packId);
  const exam = examOf(pack, st.examId), subs = subsForExam(pack, st.examId);
  const [ap, theta, done, gates, hist] = await Promise.all([activePlan(db(), userId), latestTheta(db(), userId), rungsDone(db(), userId), gatesPassed(db(), userId), testHistory(db(), userId)]);
  const focus = ap ? focusRung(ap.plan, done) : null;
  const finalOpen = await finalMockUnlocked(db(), userId, exam.targetLevel);
  void theta;
  const gate = focus ? focus.level : exam.targetLevel;
  const label = (L: number) => pack.levels.find(l => l.level === L)?.label ?? '';
  const Start = ({ purpose, children }: { purpose: string; children?: React.ReactNode }) => (
    <form action={startSessionAction} className="stack">{children}<input type="hidden" name="purpose" value={purpose} /><div><button className="pri">Start</button></div></form>
  );
  return (
    <div className="stack">
      <div><h1>Mock tests</h1><p className="mute">Every mock updates your level estimates and your progress on the plan.</p></div>
      <div className="quad">
        <div className="panel"><h3 style={{ marginTop: 0 }}>Topic mock</h3><p className="small mute">10 questions on one sub-topic, around its next level. 15 minutes.</p>
          <Start purpose="topic_mock"><select name="sub" aria-label="Sub-topic">{subs.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Start></div>
        <div className="panel"><h3 style={{ marginTop: 0 }}>Level {gate} gate mock</h3><p className="small mute">2 questions per sub-topic at level {gate} ({label(gate)}). {GATE_PASS_PCT}% passes the gate. {Math.round(subs.length * 3)} minutes.</p>
          <Start purpose="gate_mock" /></div>
        <div className="panel"><h3 style={{ marginTop: 0 }}>Full mock at {exam.name} depth</h3><p className="small mute">2 questions per sub-topic at level {exam.targetLevel}. Shows how ready you are today. {Math.round(subs.length * 3)} minutes.</p>
          <Start purpose="full_mock" /></div>
        <div className="panel" style={{ borderColor: finalOpen ? 'var(--ok)' : undefined }}><h3 style={{ marginTop: 0 }}>Final {exam.name} mock {finalOpen ? '' : '🔒'}</h3>
          <p className="small mute">3 questions per sub-topic at {exam.name} depth, {subs.length * 3 * 90 / 60} minutes. {finalOpen ? 'Unlocked: you passed the level ' + exam.targetLevel + ' gate.' : `Unlocks when you pass the level ${exam.targetLevel} gate mock.`}</p>
          {finalOpen && <Start purpose="final_mock" />}</div>
        <div className="panel"><h3 style={{ marginTop: 0 }}>Gates passed</h3>
          {gates.length ? gates.map(g => <p key={g.level} style={{ margin: '4px 0' }}><span className="chip g">Level {g.level}</span> {label(g.level)} · {fmt(g.date)}</p>) : <p className="small mute">None yet.</p>}</div>
      </div>
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Test history</h3>
        {hist.length ? (
          <table><thead><tr><th>Date</th><th>Test</th><th>Covers</th><th className="num">Score</th></tr></thead>
            <tbody>{hist.map(h => (
              <tr key={h.id}><td style={{ whiteSpace: 'nowrap' }}><a href={`/quiz/${h.id}`}>{fmt(h.date)}</a></td><td>{PURPOSE_NAME[h.purpose]}</td>
                <td>{h.sub ?? 'All sub-topics'}{h.level ? ` · L${h.level}` : ''}</td>
                <td className="num"><b style={{ color: h.score >= 75 ? 'var(--ok)' : h.score < 50 ? 'var(--pen)' : 'var(--amb)' }}>{h.score}%</b></td></tr>
            ))}</tbody></table>
        ) : <p className="small mute">No tests yet.</p>}
      </div>
    </div>
  );
}
