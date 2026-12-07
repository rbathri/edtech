'use client';
import { useActionState, useState } from 'react';
import { submitReviewAction, type FormState } from '../actions';

export function ReviewForm({ rows }: { rows: { id: string; name: string; mastery: number }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitReviewAction, undefined);
  const [disagree, setDisagree] = useState<Record<string, boolean>>({});
  return (
    <form action={action} className="panel">
      <table>
        <thead><tr><th>Sub-topic</th><th className="num">Mastery</th><th>Right?</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id}>
              <td>{r.name}<input type="hidden" name="sub" value={r.id} />
                {disagree[r.id] && (
                  <div className="small" style={{ marginTop: 8, display: 'grid', gap: 6 }}>
                    <label>How good are you at this? <select name={`rating:${r.id}`} defaultValue="3">{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} of 5</option>)}</select></label>
                    <label><input type="checkbox" name={`covered:${r.id}`} /> I recently covered this in school or coaching</label>
                  </div>
                )}
              </td>
              <td className="num">{r.mastery}%</td>
              <td>
                <select style={{ width: "auto", minWidth: 76 }} name={`agree:${r.id}`} defaultValue="yes" onChange={e => setDisagree(d => ({ ...d, [r.id]: e.target.value === 'no' }))}>
                  <option value="yes">Yes</option><option value="no">No</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <fieldset style={{ border: 0, padding: 0, margin: '18px 0 0' }}>
        <legend style={{ fontWeight: 600 }}>Overall, how accurate does this SWOT feel?</legend>
        <div className="conf" style={{ marginTop: 8 }}>
          {[1, 2, 3, 4, 5].map(n => <label key={n} className="small" style={{ fontWeight: 400 }}><input type="radio" name="accuracy" value={n} required /> {n}{n === 1 ? ' (not at all)' : n === 5 ? ' (spot on)' : ''}</label>)}
        </div>
      </fieldset>
      {state?.error && <p className="err">{state.error}</p>}
      <p style={{ marginTop: 16 }}><button className="pri" disabled={pending}>{pending ? 'Building your plan…' : 'Agree and build my plan'}</button></p>
    </form>
  );
}
