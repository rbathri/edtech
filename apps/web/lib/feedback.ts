// Pilot feedback: SWOT accuracy, step content ratings, and student flags on questions.
import type { Db } from './db';

export const FLAG_REASONS = { wrong_answer: 'The marked answer looks wrong', unclear: 'The question is unclear', typo: 'Typo or formatting problem', too_hard: 'Too hard for this level', other: 'Something else' } as const;
export type FlagReason = keyof typeof FLAG_REASONS;

const rating = (n: unknown) => { const r = Math.round(Number(n)); if (!(r >= 1 && r <= 5)) throw new Error('rating must be 1 to 5'); return r; };

export async function rateSwot(q: Db, userId: string, value: number) {
  const r = await q.query(
    `update swot_snapshot set accuracy_rating = $2 where id = (select id from swot_snapshot where student_id = $1 order by created_at desc limit 1)`, [userId, rating(value)]);
  if (!r.rowCount) throw new Error('no SWOT yet');
}

export async function rateStep(q: Db, userId: string, subTopicId: string, level: number, value: number, comment?: string) {
  await q.query(
    `insert into step_rating (student_id, sub_topic_id, level, rating, comment) values ($1, $2, $3, $4, $5)
     on conflict (student_id, sub_topic_id, level) do update set rating = excluded.rating, comment = excluded.comment, created_at = now()`,
    [userId, subTopicId, level, rating(value), comment?.trim().slice(0, 500) || null]);
}

/** A student reports a problem with a question they have seen. One open flag per student and question. */
export async function flagItem(q: Db, userId: string, itemId: string, reason: FlagReason, note?: string) {
  if (!(reason in FLAG_REASONS)) throw new Error('bad reason');
  const seen = await q.query(`select 1 from response where student_id = $1 and item_id = $2 limit 1`, [userId, itemId]);
  if (!seen.rowCount) throw new Error('question not seen');
  const open = await q.query(`select 1 from item_review where item_id = $1 and reviewer = $2 and verdict = 'student_flag' and resolved_at is null`, [itemId, userId]);
  if (open.rowCount) return;
  await q.query(`insert into item_review (item_id, reviewer, verdict, notes) values ($1, $2, 'student_flag', $3)`,
    [itemId, userId, `${reason}${note?.trim() ? `: ${note.trim().slice(0, 500)}` : ''}`]);
}

/** The latest step a student cleared that they have not rated yet, for the rating prompt. */
export async function stepToRate(q: Db, userId: string): Promise<{ subTopicId: string; level: number; name: string } | null> {
  const r = await q.query(
    `select d.sub_topic_id, d.level, s.name from rung_done d join sub_topic s on s.id = d.sub_topic_id
     left join step_rating x on x.student_id = d.student_id and x.sub_topic_id = d.sub_topic_id and x.level = d.level
     where d.student_id = $1 and x.rating is null order by d.done_on desc, d.level desc limit 1`, [userId]);
  const x = r.rows[0];
  return x ? { subTopicId: x.sub_topic_id, level: x.level, name: x.name } : null;
}
