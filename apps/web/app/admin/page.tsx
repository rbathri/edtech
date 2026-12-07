import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { isAdmin, pilotMetrics, studentList } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const userId = await requireUserId();
  if (!(await isAdmin(db(), userId))) notFound();
  const [{ metrics, counts }, students] = await Promise.all([pilotMetrics(db()), studentList(db())]);
  const good = (m: (typeof metrics)[number]) => m.value == null ? null : m.label.startsWith('Questions flagged') ? m.value < m.target : m.value >= m.target;
  return (
    <div className="stack">
      <h1>Pilot dashboard</h1>
      <p className="mute">{counts.loggedIn} students logged in, {counts.signedUp} signed up. Team phones are left out. <a href="/admin/questions">Question review →</a></p>
      <div className="panel">
        <table>
          <thead><tr><th>Pilot metric</th><th className="num">Now</th><th className="num">Target</th></tr></thead>
          <tbody>{metrics.map(m => {
            const g = good(m);
            return (
              <tr key={m.label}><td>{m.label}<div className="small mute">{m.detail}</div></td>
                <td className="num"><b style={{ color: g == null ? undefined : g ? 'var(--ok)' : 'var(--pen)' }}>{m.value == null ? '–' : `${m.value}%`}</b></td>
                <td className="num mute">{m.label.startsWith('Questions flagged') ? '<' : ''}{m.target}%</td></tr>
            );
          })}</tbody>
        </table>
      </div>
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Students</h3>
        <div style={{ overflowX: 'auto' }}>
          <table className="small">
            <thead><tr><th>Name</th><th>Class</th><th>Exam</th><th>Joined</th><th>Test</th><th>SWOT</th><th className="num">Steps</th><th className="num">Gate</th><th>Last study</th></tr></thead>
            <tbody>{students.map((s, i) => (
              <tr key={i}><td>{s.name || <span className="mute">not signed up</span>}</td><td>{s.class ?? ''}</td><td>{s.exam_id ?? ''}</td><td>{s.joined}</td>
                <td>{s.diag ? '✓' : ''}</td><td>{s.swot ? '✓' : ''}</td><td className="num">{s.steps}</td><td className="num">{s.gate ?? ''}</td><td>{s.last_study ?? ''}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
