import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { activePlan } from '@/lib/planning';
import { getStudent } from '@/lib/students';
import { loadPack, formulaSheets } from '@/lib/curriculum';
import { subsForExam } from '@edtech/engine';
import { FormulaSheets } from '@/components/FormulaSheets';
import { replanAction } from '../actions';

export const dynamic = 'force-dynamic';
const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const h = (x: number) => (Math.round(x * 10) / 10).toLocaleString('en-IN');

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ rebuilt?: string }> }) {
  const { rebuilt } = await searchParams;
  const userId = await requireUserId();
  const ap = await activePlan(db(), userId);
  if (!ap) redirect('/swot');
  const s = (await getStudent(db(), userId))!;
  const { pack } = await loadPack(db(), s.packId);
  const name = Object.fromEntries(pack.subTopics.map(x => [x.id, x.name]));
  const label = (L: number) => pack.levels[L - 1]?.label ?? `Level ${L}`;
  const p = ap.plan, exam = pack.exams.find(e => e.id === s.examId)!;
  const reach = p.gates.filter(g => g.fits).at(-1)?.level;
  const subs = subsForExam(pack, s.examId);
  const sheets = await formulaSheets(db(), subs.map(x => x.id));
  const lessonsR = await db().query(`select sub_topic_id, level from lesson where sub_topic_id = any($1::text[]) and level <= $2 order by level`, [subs.map(x => x.id), exam.targetLevel]);
  const lessonLevels = (id: string) => lessonsR.rows.filter(r => r.sub_topic_id === id).map(r => r.level as number);
  return (
    <>
      {rebuilt && <p className="note" role="status">Your plan was rebuilt from your latest levels, starting today.</p>}
      <h1>{p.fits ? `On ${h(p.weeklyHours)} h a week you reach ${exam.name} depth in time` : `On ${h(p.weeklyHours)} h a week you reach level ${reach ?? '–'}; level ${exam.targetLevel} needs about ${h(p.neededWeeklyHours)} h a week`}</h1>
      <p className="mute">{p.learnWeeks} weeks of level climbing, then {p.revisionWeeks} weeks of revision and full mocks before {fmt(s.examDate)}. 15% of each week is kept free for missed days.</p>
      <h2>Level gates</h2>
      <div className="panel">
        <table>
          <thead><tr><th>Level</th><th className="num">Ready by</th></tr></thead>
          <tbody>{p.gates.map(g => <tr key={g.level}><td>Level {g.level} · {label(g.level)}</td><td className="num">{g.date ? fmt(g.date) : <span className="err">Needs more hours</span>}</td></tr>)}</tbody>
        </table>
        <p className="small mute">Each gate ends with a level mock test. Pass at 75% to confirm the level.</p>
      </div>
      <h2>Next four weeks</h2>
      <div className="panel">
        {p.weeks.slice(0, 4).map(w => (
          <div key={w.index} style={{ marginBottom: 12 }}>
            <b>Week {w.index + 1} · from {fmt(w.start)}</b>
            <ul style={{ margin: '4px 0' }}>{w.items.length ? w.items.map((it, i) => <li key={i}><a href={`/learn/${encodeURIComponent(it.subTopicId)}/${it.level}`}>{name[it.subTopicId]} to level {it.level}</a> <span className="mute">({h(it.hours)} h)</span></li>) : <li className="mute">Revision and buffer</li>}</ul>
          </div>
        ))}
      </div>
      <p><a className="pri" href="/today">Start today’s tasks</a></p>
      <form action={replanAction} id="rebuild" className="panel" style={{ marginTop: 20 }}>
        <p style={{ marginTop: 0 }}><b>Far ahead or behind?</b> Rebuild the plan from your latest levels, starting today. Steps you cleared stay cleared.</p>
        <button className="ghost">Rebuild my plan</button>
      </form>
      <h2>Lessons by topic</h2>
      <div className="panel">
        <p className="small mute" style={{ marginTop: 0 }}>Every step has a full lesson with diagrams, worked examples and teacher audio. Open any level to revise or read ahead.</p>
        <table><tbody>{subs.map(x => (
          <tr key={x.id}><td>{x.name}</td><td>{lessonLevels(x.id).map(L => <a key={L} className="chip" style={{ marginRight: 6, textDecoration: 'none' }} href={`/learn/${encodeURIComponent(x.id)}/${L}`}>L{L}</a>)}</td></tr>
        ))}</tbody></table>
      </div>
      <h2 id="formulas">Formula sheet</h2>
      <p className="small mute">Every formula of the unit, one sheet per topic. <a href="/formulas">Open all for printing</a>.</p>
      <FormulaSheets sheets={sheets} />
    </>
  );
}
