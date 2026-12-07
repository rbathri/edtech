'use client';
import { useActionState } from 'react';
import { flagItemAction, type FormState } from '../../actions';

const REASONS: [string, string][] = [['wrong_answer', 'The marked answer looks wrong'], ['unclear', 'The question is unclear'], ['typo', 'Typo or formatting problem'], ['too_hard', 'Too hard for this level'], ['other', 'Something else']];

export function FlagForm({ itemId }: { itemId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(flagItemAction, undefined);
  if (state?.ok) return <p className="small" role="status" style={{ color: 'var(--ok)', margin: '6px 0 0' }}>{state.ok}</p>;
  return (
    <details className="small" style={{ marginTop: 6 }}>
      <summary className="mute" style={{ cursor: 'pointer' }}>Report a problem with this question</summary>
      <form action={action} style={{ display: 'grid', gap: 8, marginTop: 8 }}>
        <input type="hidden" name="item" value={itemId} />
        <select name="reason" aria-label="What is wrong" defaultValue="wrong_answer">{REASONS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input name="note" placeholder="Anything else? (optional)" maxLength={500} />
        <div><button className="ghost" disabled={pending}>{pending ? 'Sending…' : 'Send report'}</button></div>
        {state?.error && <p className="err">{state.error}</p>}
      </form>
    </details>
  );
}
