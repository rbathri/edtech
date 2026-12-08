// Shared body of the lesson pages: the lesson, other levels of the same sub-topic, and tier practice.
import type { CurriculumPack, Item } from '@edtech/engine';
import LessonView from '@/components/LessonView';
import { TierPicker } from '@/components/TierPicker';
import { tierCounts } from '@/lib/progress';
import type { Lesson } from '@/lib/lesson';
import type { Note } from '@/lib/curriculum';

export function LessonBody({ lesson, note, pack, items, subTopicId, level, levels, children }: {
  lesson: Lesson | null; note: Note | null; pack: CurriculumPack; items: Item[]; subTopicId: string; level: number; levels: number[]; children?: React.ReactNode;
}) {
  const sub = pack.subTopics.find(s => s.id === subTopicId);
  const label = pack.levels.find(l => l.level === level)?.label ?? '';
  const counts = tierCounts(items)[subTopicId] ?? {};
  return (
    <div className="stack">
      {lesson ? <LessonView lesson={lesson} stepLabel={`${sub?.name ?? ''} · level ${level} · ${label}`} /> : note && (
        <div className="panel"><h1>{note.title}</h1><ul>{note.points.map((p, i) => <li key={i}>{p}</li>)}</ul>{note.example && <div className="formula"><b>Example.</b> {note.example}</div>}</div>
      )}
      {children}
      <div className="panel">
        <h2 style={{ marginTop: 0 }}>Practise {sub?.name ?? 'this topic'} by level</h2>
        <p className="small mute">Pick the depth you want. Every answer was worked out again by code, and every question has a full solution.</p>
        <TierPicker subTopicId={subTopicId} tiers={pack.tiers ?? []} counts={counts} />
      </div>
      {levels.length > 1 && (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>This topic at other levels</h3>
          <div className="tabs">{levels.map(L => <a key={L} className={L === level ? 'on' : ''} href={`/learn/${encodeURIComponent(subTopicId)}/${L}`}>Level {L} · {pack.levels.find(x => x.level === L)?.short}</a>)}</div>
        </div>
      )}
    </div>
  );
}
