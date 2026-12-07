// Buttons to practise one sub-topic at a chosen tier: board, topic-wise, JEE Main, JEE Advanced, most challenging.
import type { Tier } from '@edtech/engine';
import { startSessionAction } from '@/app/actions';

export function TierPicker({ subTopicId, tiers, counts }: { subTopicId: string; tiers: Tier[]; counts: Record<string, number> }) {
  const open = tiers.filter(t => (counts[t.id] ?? 0) > 0);
  if (!open.length) return null;
  return (
    <form action={startSessionAction} className="tiers">
      <input type="hidden" name="purpose" value="tier_practice" /><input type="hidden" name="sub" value={subTopicId} />
      {open.map((t, i) => (
        <button key={t.id} name="tier" value={t.id} className={`tier t${i}`}>
          <b>{t.name}</b><small>{t.about}</small><span className="small mute">{counts[t.id]} questions · 5 at a time, with solutions</span>
        </button>
      ))}
    </form>
  );
}
