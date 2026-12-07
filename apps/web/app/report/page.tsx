import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { parentMessageFor, PERIODS } from '@/lib/reports';
import { aiAvailable, isParentLang } from '@/lib/parentMessage';
import { PARENT_LANGS } from '@edtech/engine';
import { hasFinishedDiagnostic } from '@/lib/assessment';
import { ShareReport } from './ShareReport';

export const dynamic = 'force-dynamic';
const LABEL: Record<number, string> = { 1: 'Today', 7: 'This week', 30: 'This month', 91: 'This quarter' };
const RAG: Record<string, [string, string]> = { green: ['g', 'On track'], amber: ['a', 'Slightly behind, recoverable'], red: ['r', 'Needs attention'] };
const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}` : `${m} min`);

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ p?: string; lang?: string }> }) {
  const userId = await requireUserId();
  if (!(await hasFinishedDiagnostic(db(), userId))) redirect('/');
  const sp = await searchParams;
  const p = Number(sp.p) || 7;
  const ai = aiAvailable();
  const lang = ai && sp.lang && isParentLang(sp.lang) ? sp.lang : 'English';
  const period = (PERIODS as readonly number[]).includes(p) ? p : 7;
  const r = await parentMessageFor(db(), userId, period, lang);
  if (!r) redirect('/onboarding');
  const d = r.report;
  return (
    <div className="stack">
      <h1>Progress report</h1>
      <nav className="tabs">{PERIODS.map(x => <a key={x} href={`/report?p=${x}${lang !== 'English' ? `&lang=${lang}` : ''}`} className={x === period ? 'on' : ''}>{LABEL[x]}</a>)}</nav>
      <div className="quad">
        <div className="panel"><p className="small mute" style={{ margin: 0 }}>Status</p><p style={{ margin: '4px 0' }}><span className={`chip ${RAG[d.rag][0]}`}>{RAG[d.rag][1]}</span></p></div>
        <div className="panel"><p className="small mute" style={{ margin: 0 }}>Study time</p><p className="big" style={{ margin: 0 }}>{d.adherencePct}%</p><p className="small mute" style={{ margin: 0 }}>{hm(d.studiedMinutes)} of {hm(d.plannedMinutes)} planned</p></div>
        <div className="panel"><p className="small mute" style={{ margin: 0 }}>Level</p><p className="big" style={{ margin: 0 }}>{d.levelNow}</p><p className="small mute" style={{ margin: 0 }}>from {d.levelFrom}, {d.targetLevel} needed · {d.stepsCleared} step{d.stepsCleared === 1 ? '' : 's'} cleared</p></div>
        <div className="panel"><p className="small mute" style={{ margin: 0 }}>Tests</p><p className="big" style={{ margin: 0 }}>{d.testsTaken ? `${d.avgScorePct}%` : '–'}</p><p className="small mute" style={{ margin: 0 }}>{d.testsTaken} taken</p></div>
      </div>
      <div className="panel">
        <p style={{ marginTop: 0 }}><b>Highlight:</b> {d.highlight}</p>
        <p style={{ marginBottom: 0 }}><b>Concern:</b> {d.concern}</p>
      </div>
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Depth reached per sub-topic</h3>
        <table><tbody>{r.levels.map(l => <tr key={l.name}><td>{l.name}</td><td className="num">level {l.theta.toFixed(1)}</td><td className="num">{l.mastery}%</td></tr>)}</tbody></table>
      </div>
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Message for {r.parentName ? r.parentName : 'your parent'}</h3>
        <form className="acts" style={{ marginTop: 0, marginBottom: 12, alignItems: 'center' }}>
          <input type="hidden" name="p" value={period} />
          <label className="small" htmlFor="lang" style={{ fontWeight: 400 }}>Language</label>
          <select id="lang" name="lang" defaultValue={lang} disabled={!ai} style={{ width: 'auto' }}>{PARENT_LANGS.map(l => <option key={l}>{l}</option>)}</select>
          {ai && <button className="ghost">Write it</button>}
        </form>
        {!ai && <p className="small mute">Other languages switch on once the Claude API key is added.</p>}
        {r.message.note && <p className="small note">{r.message.note}</p>}
        <pre className="msg" lang={r.message.lang === 'English' ? 'en' : undefined}>{r.message.text}</pre>
        {r.message.writer !== 'template' && <p className="small mute">Written by Claude from the numbers above. Every number was checked against the report.</p>}
        <ShareReport period={period} lang={r.message.lang} hasPhone={!!r.parentPhone && r.whatsappOptIn} />
      </div>
    </div>
  );
}
