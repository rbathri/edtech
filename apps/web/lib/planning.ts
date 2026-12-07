import { buildPlan, effectiveTheta, examOf, subsForExam, swot, type Plan, type SwotRow } from '@edtech/engine';
import type { Db } from './db';
import { loadPack } from './curriculum';
import { getStudent } from './students';
import { latestSwot, type Review } from './assessment';

/** The student agrees (or not) with each SWOT row, then the SWOT is locked and the first plan is built from it. */
export async function lockSwotAndPlan(q: Db, userId: string, review: Record<string, Review>, start = new Date().toISOString().slice(0, 10)): Promise<string> {
  const sw = await latestSwot(q, userId);
  if (!sw) throw new Error('no SWOT yet');
  const clean = Object.fromEntries(Object.entries(review).filter(([k]) => sw.rows.some(r => r.subTopicId === k)).map(([k, v]) => [k, {
    agree: !!v.agree, rating: v.agree ? undefined : Math.max(1, Math.min(5, Math.round(Number(v.rating) || 3))), covered: !!v.covered,
  }]));
  await q.query(`update swot_snapshot set student_review = $2, locked_at = coalesce(locked_at, now()) where id = $1`, [sw.id, JSON.stringify(clean)]);
  return buildAndStorePlan(q, userId, sw.id, sw.rows, clean, start);
}

export async function buildAndStorePlan(q: Db, userId: string, swotId: string, rows: SwotRow[], review: Record<string, Review>, start: string): Promise<string> {
  const student = await getStudent(q, userId);
  if (!student) throw new Error('profile missing');
  const { pack } = await loadPack(q, student.packId);
  const exam = examOf(pack, student.examId), subs = subsForExam(pack, student.examId);
  const base = Object.fromEntries(rows.map(r => [r.subTopicId, +effectiveTheta(r.theta, exam.targetLevel, review[r.subTopicId]?.rating).toFixed(2)]));
  const plan = buildPlan(subs, exam, {
    className: student.className, examId: student.examId, examDate: student.examDate,
    weekdayHours: student.weekdayHours, weekendHours: student.weekendHours,
    review: Object.fromEntries(Object.entries(review).map(([k, v]) => [k, { rating: v.rating, covered: v.covered }])),
  }, base, rows, start, pack.levels);
  await q.query(`update study_plan set active = false where student_id = $1 and active`, [userId]);
  const r = await q.query<{ id: string }>(`insert into study_plan (student_id, swot_id, start_date, base_theta, plan) values ($1, $2, $3, $4, $5) returning id`,
    [userId, swotId, start, JSON.stringify(base), JSON.stringify(plan)]);
  return r.rows[0].id;
}

export async function activePlan(q: Db, userId: string): Promise<{ id: string; start: string; plan: Plan } | null> {
  const r = await q.query(`select id, to_char(start_date, 'YYYY-MM-DD') as start, plan from study_plan where student_id = $1 and active order by created_at desc limit 1`, [userId]);
  return r.rows[0] ? { id: r.rows[0].id, start: r.rows[0].start, plan: r.rows[0].plan } : null;
}

/**
 * Rebuilds the plan from the latest level estimates, from today. Used when the student is well ahead or behind.
 * Steps already cleared stay cleared; the SWOT the student agreed stays as it was.
 */
export async function replan(q: Db, userId: string, start = new Date().toISOString().slice(0, 10)): Promise<string> {
  const student = await getStudent(q, userId);
  const sw = await latestSwot(q, userId);
  if (!student || !sw?.lockedAt) throw new Error('no agreed SWOT yet');
  const { pack } = await loadPack(q, student.packId);
  const exam = examOf(pack, student.examId), subs = subsForExam(pack, student.examId);
  const ab = await q.query(`select distinct on (sub_topic_id) sub_topic_id, theta, sd, n from ability where student_id = $1 order by sub_topic_id, as_of desc`, [userId]);
  const done = await q.query(`select sub_topic_id, max(level) as level from rung_done where student_id = $1 group by sub_topic_id`, [userId]);
  const cleared = Object.fromEntries(done.rows.map(x => [x.sub_topic_id, Number(x.level)]));
  // a cleared step counts as reached even if the estimate is a little lower
  const abilities = Object.fromEntries(ab.rows.map(x => [x.sub_topic_id, { theta: Math.max(Number(x.theta), cleared[x.sub_topic_id] ?? 0), sd: Number(x.sd), n: x.n }]));
  const rows = swot(subs, abilities, exam);
  return buildAndStorePlan(q, userId, sw.id, rows, {}, start);
}
