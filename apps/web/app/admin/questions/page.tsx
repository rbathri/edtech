import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { isAdmin, reviewQueue } from '@/lib/admin';
import { loadPack, DEFAULT_PACK } from '@/lib/curriculum';
import { reviewItemAction } from '../../actions';

export const dynamic = 'force-dynamic';

export default async function Questions({ searchParams }: { searchParams: Promise<{ flagged?: string; sub?: string; level?: string }> }) {
  const userId = await requireUserId();
  if (!(await isAdmin(db(), userId))) notFound();
  const sp = await searchParams;
  const flagged = sp.flagged !== '0';
  const { pack } = await loadPack(db(), DEFAULT_PACK);
  const items = await reviewQueue(db(), { flagged, sub: sp.sub || undefined, level: sp.level ? Number(sp.level) : undefined });
  const back = `/admin/questions?flagged=${flagged ? 1 : 0}${sp.sub ? `&sub=${sp.sub}` : ''}${sp.level ? `&level=${sp.level}` : ''}`;
  return (
    <div className="stack">
      <h1>Question review</h1>
      <form className="row" style={{ alignItems: 'end' }}>
        <label className="small">Show<select name="flagged" defaultValue={flagged ? '1' : '0'}><option value="1">Flagged by students</option><option value="0">All, hardest first</option></select></label>
        <label className="small">Sub-topic<select name="sub" defaultValue={sp.sub ?? ''}><option value="">All</option>{pack.subTopics.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="small">Level<select name="level" defaultValue={sp.level ?? ''}><option value="">All</option>{pack.levels.map(l => <option key={l.level} value={l.level}>{l.level} · {l.short}</option>)}</select></label>
        <div className="field"><button className="ghost">Filter</button></div>
      </form>
      {!items.length && <p className="mute">{flagged ? 'No open student reports.' : 'No questions match.'}</p>}
      {items.map(it => (
        <div key={it.id} className="panel">
          <p className="small mute" style={{ margin: 0 }}>{it.id} · {it.subTopic} · level {it.level} · {it.status} · served {it.served}{it.pctCorrect != null ? ` · ${it.pctCorrect}% correct` : ''}</p>
          <p style={{ fontSize: 17 }}>{it.stem}</p>
          <ol type="A">{it.options.map((o, i) => <li key={i} style={i === it.answerIndex ? { fontWeight: 700, color: 'var(--ok)' } : undefined}>{o}</li>)}</ol>
          <p className="small mute">{it.solution}</p>
          {it.flags.map((f, i) => <p key={i} className="small" style={{ margin: '4px 0' }}><span className="chip r">student report</span> {f.reason} · {f.at}</p>)}
          <form action={reviewItemAction} className="acts">
            <input type="hidden" name="item" value={it.id} /><input type="hidden" name="back" value={back} />
            <input name="notes" placeholder="Note (optional)" style={{ flex: 1, minWidth: 180 }} />
            <button className="ghost" name="verdict" value="approve">Correct, keep</button>
            <button className="ghost" name="verdict" value="fix">Needs a fix (hide)</button>
            <button className="ghost" name="verdict" value="reject">Remove</button>
          </form>
        </div>
      ))}
    </div>
  );
}
