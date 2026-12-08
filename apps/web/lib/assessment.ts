import { askedIn } from '@/components/MathText';
import {
  abilityBySubTopic, behaviourFlags, examOf, expectedDiagnosticLength, nextDiagnosticItem, subsForExam, swot,
  type Confidence, type Response, type SwotRow,
} from '@edtech/engine';
import type { Db } from './db';
import { loadPack } from './curriculum';
import { getStudent } from './students';

export interface PublicQuestion { itemId: string; subTopic: string; level: number; stem: string; options: string[]; asked?: string }
export interface Progress { answered: number; expected: number }
export interface SwotView { id: string; rows: SwotRow[]; flags: { kind: string; text: string }[]; createdAt: string; lockedAt: string | null; review: Record<string, Review> | null }
export interface Review { agree: boolean; rating?: number; covered?: boolean }

async function context(q: Db, userId: string) {
  const student = await getStudent(q, userId);
  if (!student) throw new Error('profile missing');
  const { pack, items } = await loadPack(q, student.packId);
  const exam = examOf(pack, student.examId);
  const subs = subsForExam(pack, student.examId);
  const prior = pack.classStartLevel[student.className] ?? 1;
  return { student, pack, items, exam, subs, prior };
}

async function openSession(q: Db, userId: string): Promise<string> {
  const open = await q.query<{ id: string }>(
    `select id from test_session where student_id = $1 and kind = 'diagnostic' and finished_at is null order by started_at desc limit 1`, [userId]);
  if (open.rows[0]) return open.rows[0].id;
  const s = await q.query<{ id: string }>(`insert into test_session (student_id, kind) values ($1, 'diagnostic') returning id`, [userId]);
  return s.rows[0].id;
}

async function sessionResponses(q: Db, sessionId: string): Promise<Response[]> {
  const r = await q.query(
    `select r.item_id, i.sub_topic_id, i.a, i.b, i.c, r.correct, r.confidence, r.seconds
     from response r join item i on i.id = r.item_id where r.session_id = $1 order by r.id`, [sessionId]);
  return r.rows.map(x => ({ itemId: x.item_id, subTopicId: x.sub_topic_id, a: Number(x.a), b: Number(x.b), c: Number(x.c),
    correct: x.correct, confidence: x.confidence, seconds: x.seconds, source: 'diagnostic' as const }));
}

/** The next question of the adaptive diagnostic, or null when the engine has measured every sub-topic. */
export async function nextQuestion(q: Db, userId: string): Promise<{ question: PublicQuestion | null; progress: Progress }> {
  const c = await context(q, userId);
  const sessionId = await openSession(q, userId);
  const responses = await sessionResponses(q, sessionId);
  const item = nextDiagnosticItem(c.items, c.subs, responses, c.prior, c.exam.targetLevel);
  const progress = { answered: responses.length, expected: Math.max(responses.length + (item ? 1 : 0), expectedDiagnosticLength(c.subs.length)) };
  if (!item) return { question: null, progress };
  const sub = c.subs.find(s => s.id === item.subTopicId)!;
  return { question: { itemId: item.id, subTopic: sub.name, level: Math.round(item.b), stem: item.stem, options: item.options, asked: askedIn(item.tags) }, progress };
}

export async function answerQuestion(q: Db, userId: string, itemId: string, choice: number, confidence: Confidence, seconds: number) {
  const sessionId = await openSession(q, userId);
  const it = await q.query<{ answer_index: number; solution: string }>(`select answer_index, solution from item where id = $1 and status = 'approved'`, [itemId]);
  if (!it.rows[0]) throw new Error('unknown question');
  const dup = await q.query(`select 1 from response where session_id = $1 and item_id = $2`, [sessionId, itemId]);
  if (dup.rowCount) throw new Error('already answered');
  if (!['sure', 'unsure', 'guess'].includes(confidence) || !(choice >= 0 && choice < 4)) throw new Error('bad answer');
  const correct = choice === it.rows[0].answer_index;
  await q.query(`insert into response (student_id, session_id, item_id, correct, confidence, seconds, choice) values ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, sessionId, itemId, correct, confidence, Math.max(0, Math.min(3600, Math.round(seconds))), choice]);
  return { correct, answerIndex: it.rows[0].answer_index, solution: it.rows[0].solution };
}

/** Ends the diagnostic: stores ability per sub-topic and a SWOT snapshot. */
export async function finishAssessment(q: Db, userId: string, today = new Date().toISOString().slice(0, 10)): Promise<string> {
  const c = await context(q, userId);
  const sessionId = await openSession(q, userId);
  const responses = await sessionResponses(q, sessionId);
  if (!responses.length) throw new Error('no answers yet');
  const ab = abilityBySubTopic(responses, c.subs.map(s => s.id), c.prior);
  for (const [sub, a] of Object.entries(ab))
    await q.query(`insert into ability (student_id, sub_topic_id, theta, sd, n, as_of) values ($1, $2, $3, $4, $5, $6)
                   on conflict (student_id, sub_topic_id, as_of) do update set theta = excluded.theta, sd = excluded.sd, n = excluded.n`,
      [userId, sub, a.theta.toFixed(2), a.sd.toFixed(2), a.n, today]);
  const rows = swot(c.subs, ab, c.exam), flags = behaviourFlags(responses);
  const score = Math.round((100 * responses.filter(r => r.correct).length) / responses.length);
  await q.query(`update test_session set finished_at = now(), score_pct = $2 where id = $1`, [sessionId, score]);
  const s = await q.query<{ id: string }>(`insert into swot_snapshot (student_id, rows, flags) values ($1, $2, $3) returning id`,
    [userId, JSON.stringify(rows), JSON.stringify(flags)]);
  return s.rows[0].id;
}

export async function latestSwot(q: Db, userId: string): Promise<SwotView | null> {
  const r = await q.query(`select id, rows, flags, student_review, created_at, locked_at from swot_snapshot where student_id = $1 order by created_at desc limit 1`, [userId]);
  const x = r.rows[0];
  return x ? { id: x.id, rows: x.rows, flags: x.flags, review: x.student_review, createdAt: String(x.created_at), lockedAt: x.locked_at ? String(x.locked_at) : null } : null;
}

export async function hasFinishedDiagnostic(q: Db, userId: string): Promise<boolean> {
  const r = await q.query(`select 1 from test_session where student_id = $1 and kind = 'diagnostic' and finished_at is not null limit 1`, [userId]);
  return !!r.rowCount;
}
