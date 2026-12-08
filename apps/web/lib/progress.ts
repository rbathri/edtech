// Daily loop, practice and mock sessions, step and gate results. Numbers come from @edtech/engine.
import { askedIn } from '@/components/MathText';
import {
  abilityBySubTopic, dailyMinutes, examOf, focusRung, fullMockWants, gateMockWants, pickItems, planStatus, practiceWants,
  revisionPick, rungKey, stepPassed, stepTestWants, subsForExam, topicMockWants, TASK_SHARE, overallLevel, GATE_PASS_PCT,
  type Confidence, type Item, type Response, type Rung, type TaskKind, type Want,
} from '@edtech/engine';
import type { Db } from './db';
import { loadPack, type Note } from './curriculum';
import { getStudent } from './students';
import { activePlan } from './planning';

export type Purpose = 'practice' | 'revise' | 'step_test' | 'topic_mock' | 'gate_mock' | 'full_mock' | 'final_mock' | 'tier_practice';
const KIND: Record<Purpose, string> = { practice: 'practice', revise: 'practice', step_test: 'topic_mock', topic_mock: 'topic_mock', gate_mock: 'gate_mock', full_mock: 'full_mock', final_mock: 'full_mock', tier_practice: 'practice' };
export const PURPOSE_NAME: Record<Purpose, string> = {
  practice: 'Practice', revise: 'Revision', step_test: 'Step test', topic_mock: 'Topic mock', gate_mock: 'Gate mock', full_mock: 'Full mock', final_mock: 'Final mock', tier_practice: 'Practice by level',
};
/** Questions in one tier practice set. */
export const TIER_SET = 5;
const TASK_OF: Partial<Record<Purpose, TaskKind>> = { practice: 'practice', revise: 'revise', step_test: 'test' };

export const todayIST = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

async function context(q: Db, userId: string) {
  const student = await getStudent(q, userId);
  if (!student) throw new Error('profile missing');
  const { pack, items, allItems, notes } = await loadPack(q, student.packId);
  const exam = examOf(pack, student.examId), subs = subsForExam(pack, student.examId);
  const prior = pack.classStartLevel[student.className] ?? 1;
  return { student, pack, items, allItems, notes, exam, subs, prior };
}

export async function latestTheta(q: Db, userId: string): Promise<Record<string, number>> {
  const r = await q.query(`select distinct on (sub_topic_id) sub_topic_id, theta from ability where student_id = $1 order by sub_topic_id, as_of desc`, [userId]);
  return Object.fromEntries(r.rows.map(x => [x.sub_topic_id, Number(x.theta)]));
}

/** Theta per sub-topic as it stood before a date (the earliest record if none is older). */
export async function thetaBefore(q: Db, userId: string, date: string): Promise<Record<string, number>> {
  const r = await q.query(
    `select distinct on (sub_topic_id) sub_topic_id, theta from ability where student_id = $1
     order by sub_topic_id, (as_of < $2) desc, case when as_of < $2 then as_of end desc nulls last, as_of asc`, [userId, date]);
  return Object.fromEntries(r.rows.map(x => [x.sub_topic_id, Number(x.theta)]));
}

/** Re-estimates every sub-topic from all of the student's answers and stores it for today. */
export async function recomputeAbility(q: Db, userId: string, day: string) {
  const c = await context(q, userId);
  const r = await q.query(
    `select r.item_id, i.sub_topic_id, i.a, i.b, i.c, r.correct, r.confidence, r.seconds from response r join item i on i.id = r.item_id where r.student_id = $1 order by r.id`, [userId]);
  const responses: Response[] = r.rows.map(x => ({ itemId: x.item_id, subTopicId: x.sub_topic_id, a: Number(x.a), b: Number(x.b), c: Number(x.c),
    correct: x.correct, confidence: x.confidence, seconds: x.seconds, source: 'practice' as const }));
  const ab = abilityBySubTopic(responses, c.subs.map(s => s.id), c.prior);
  for (const [sub, a] of Object.entries(ab))
    await q.query(`insert into ability (student_id, sub_topic_id, theta, sd, n, as_of) values ($1, $2, $3, $4, $5, $6)
                   on conflict (student_id, sub_topic_id, as_of) do update set theta = excluded.theta, sd = excluded.sd, n = excluded.n`,
      [userId, sub, a.theta.toFixed(2), a.sd.toFixed(2), a.n, day]);
}

export async function rungsDone(q: Db, userId: string): Promise<Record<string, string>> {
  const r = await q.query(`select sub_topic_id, level, to_char(done_on, 'YYYY-MM-DD') as d from rung_done where student_id = $1`, [userId]);
  return Object.fromEntries(r.rows.map(x => [rungKey(x.sub_topic_id, x.level), x.d]));
}

export async function gatesPassed(q: Db, userId: string): Promise<{ level: number; date: string }[]> {
  const r = await q.query(`select level, to_char(passed_on, 'YYYY-MM-DD') as d from gate_pass where student_id = $1 order by level`, [userId]);
  return r.rows.map(x => ({ level: x.level, date: x.d }));
}

/** The note that teaches a step: the highest-level note for that sub-topic at or below the step. */
export function noteFor(notes: Note[], subTopicId: string, level: number): Note | null {
  return notes.filter(n => n.subTopicId === subTopicId && n.level <= level).sort((a, b) => b.level - a.level)[0]
    ?? notes.filter(n => n.subTopicId === subTopicId).sort((a, b) => a.level - b.level)[0] ?? null;
}

export interface TodayView {
  date: string; minutes: number; focus: (Rung & { name: string; levelLabel: string }) | null; stepIndex: number; steps: number;
  stepsAhead: number; next: { name: string; level: number } | null;
  tasks: { kind: TaskKind; minutes: number; done: boolean; text: string }[];
  note: Note | null; example: { stem: string; options: string[]; answerIndex: number; solution: string } | null;
  revise: { subTopicId: string; level: number; why: string; name: string } | null;
  examName: string; targetLevel: number;
}

export async function today(q: Db, userId: string, date = todayIST()): Promise<TodayView | null> {
  const c = await context(q, userId);
  const ap = await activePlan(q, userId);
  if (!ap) return null;
  const [theta, done, logs] = await Promise.all([
    latestTheta(q, userId), rungsDone(q, userId),
    q.query(`select distinct kind from study_log where student_id = $1 and day = $2`, [userId, date]),
  ]);
  const doneToday = new Set(logs.rows.map(x => x.kind));
  const focus = focusRung(ap.plan, done);
  const name = (id: string) => c.subs.find(s => s.id === id)?.name ?? id;
  const minutes = dailyMinutes(date, c.student.weekdayHours, c.student.weekendHours);
  const status = planStatus(ap.plan, ap.start, date, focus);
  const rv = revisionPick(done, date, focus, c.subs);
  const fi = focus ? ap.plan.rungs.indexOf(focus) : ap.plan.rungs.length;
  const nx = ap.plan.rungs[fi + 1];
  const note = focus ? noteFor(c.notes, focus.subTopicId, focus.level) : null;
  const lesson = focus ? (await q.query(`select title from lesson where sub_topic_id = $1 and level <= $2 order by level desc limit 1`, [focus.subTopicId, focus.level])).rows[0] as { title: string } | undefined : undefined;
  let example: TodayView['example'] = null;
  if (focus) {
    const [it] = pickItems(c.items, [{ subTopicId: focus.subTopicId, level: focus.level }], new Set(), `${userId}:${date}:ex`);
    if (it) example = { stem: it.stem, options: it.options, answerIndex: it.answerIndex, solution: it.solution };
  }
  const m = (k: TaskKind) => Math.round(minutes * TASK_SHARE[k]);
  return {
    date, minutes, stepIndex: fi, steps: ap.plan.rungs.length, stepsAhead: status.stepsAhead,
    focus: focus ? { ...focus, name: name(focus.subTopicId), levelLabel: c.pack.levels.find(l => l.level === focus.level)?.label ?? '' } : null,
    next: nx ? { name: name(nx.subTopicId), level: nx.level } : null,
    tasks: focus ? [
      { kind: 'learn', minutes: m('learn'), done: doneToday.has('learn'), text: `${lesson?.title ?? note?.title ?? 'Lesson'}: full lesson with diagrams, worked examples and teacher audio` },
      { kind: 'practice', minutes: m('practice'), done: doneToday.has('practice'), text: `5 questions at level ${focus.level}, with solutions` },
      { kind: 'test', minutes: m('test'), done: doneToday.has('test'), text: `8 questions, 12 minutes. ${GATE_PASS_PCT}% clears this step` },
      { kind: 'revise', minutes: m('revise'), done: doneToday.has('revise'), text: rv ? `${name(rv.subTopicId)}, level ${rv.level} (${rv.why}): 3 questions` : '3 questions' },
    ] : [],
    note, example, revise: rv ? { ...rv, name: name(rv.subTopicId) } : null,
    examName: c.exam.name, targetLevel: c.exam.targetLevel,
  };
}

export async function logStudy(q: Db, userId: string, day: string, kind: string, minutes: number) {
  await q.query(`insert into study_log (student_id, day, kind, minutes) values ($1, $2, $3, $4)`, [userId, day, kind, Math.max(1, Math.round(minutes))]);
}

export async function markLearned(q: Db, userId: string, date = todayIST()) {
  const t = await today(q, userId, date);
  if (!t?.focus) throw new Error('nothing to learn');
  await logStudy(q, userId, date, 'learn', t.tasks[0].minutes);
}

/** Starts a practice session, step test or mock. Returns the session id. */
export async function startSession(q: Db, userId: string, purpose: Purpose, opts: { subTopicId?: string; tier?: string } = {}, date = todayIST()): Promise<string> {
  const c = await context(q, userId);
  const ap = await activePlan(q, userId);
  const [theta, done] = await Promise.all([latestTheta(q, userId), rungsDone(q, userId)]);
  const focus = ap ? focusRung(ap.plan, done) : null;
  const sub = (id: string) => { const s = c.subs.find(x => x.id === id); if (!s) throw new Error('unknown sub-topic'); return s; };
  let wants: Want[], level: number | null = null, subId: string | null = null, limit: number | null = null, feedback = false;
  const seenR = await q.query(`select distinct item_id from response where student_id = $1`, [userId]);
  const seen = new Set<string>(seenR.rows.map(x => x.item_id));
  if (purpose === 'tier_practice') {
    const s = sub(opts.subTopicId ?? ''), tier = (c.pack.tiers ?? []).find(t => t.id === opts.tier);
    if (!tier) throw new Error('unknown tier');
    const picked = tierPick(c.allItems, s.id, tier.id, seen, `${userId}:${tier.id}:${Date.now()}`);
    if (!picked.length) throw new Error('no questions available');
    const lv = Math.round(picked.reduce((a, i) => a + i.b, 0) / picked.length);
    const r = await q.query<{ id: string }>(
      `insert into test_session (student_id, kind, purpose, level, sub_topic_id, item_ids, feedback, time_limit_s, tier) values ($1, 'practice', 'tier_practice', $2, $3, $4, true, null, $5) returning id`,
      [userId, lv, s.id, picked.map(i => i.id), tier.id]);
    return r.rows[0].id;
  }
  if (purpose === 'practice' || purpose === 'step_test') {
    if (!focus) throw new Error('every step is done');
    subId = focus.subTopicId; level = focus.level;
    wants = purpose === 'practice' ? practiceWants(sub(subId), level) : stepTestWants(sub(subId), level, c.exam.targetLevel + 1);
    feedback = purpose === 'practice'; limit = purpose === 'step_test' ? 12 * 60 : null;
  } else if (purpose === 'revise') {
    const rv = revisionPick(done, date, focus, c.subs);
    if (!rv) throw new Error('nothing to revise yet');
    subId = rv.subTopicId; level = rv.level; wants = practiceWants(sub(subId), level, 3); feedback = true;
  } else if (purpose === 'topic_mock') {
    const s = sub(opts.subTopicId ?? c.subs[0].id);
    subId = s.id; level = Math.min(Math.max(Math.floor(theta[s.id] ?? c.prior) + 1, s.minLevel), s.maxLevel ?? c.exam.targetLevel, c.exam.targetLevel);
    wants = topicMockWants(s, level, c.exam.targetLevel + 1); limit = 15 * 60;
  } else if (purpose === 'gate_mock') {
    level = focus ? focus.level : c.exam.targetLevel;
    wants = gateMockWants(c.subs, level); limit = wants.length * 90;
  } else if (purpose === 'final_mock') {
    if (!(await finalMockUnlocked(q, userId, c.exam.targetLevel))) throw new Error('final mock is locked');
    level = c.exam.targetLevel;
    wants = c.subs.flatMap(s => [level!, level!, level! - 1].map(x => ({ subTopicId: s.id, level: Math.max(s.minLevel, Math.min(x, s.maxLevel ?? x)) })));
    limit = wants.length * 90;
  } else {
    level = c.exam.targetLevel; wants = fullMockWants(c.subs, c.exam); limit = wants.length * 90;
  }
  const picked = pickItems(c.items, wants, seen, `${userId}:${purpose}:${Date.now()}`);
  if (!picked.length) throw new Error('no questions available');
  const r = await q.query<{ id: string }>(
    `insert into test_session (student_id, kind, purpose, level, sub_topic_id, item_ids, feedback, time_limit_s) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    [userId, KIND[purpose], purpose, level, subId, picked.map(i => i.id), feedback, limit]);
  return r.rows[0].id;
}

/** Up to TIER_SET questions of one tier for a sub-topic: unseen ones first, otherwise in a fresh random order. */
export function tierPick(bank: Item[], subTopicId: string, tier: string, seen: Set<string>, seed: string): Item[] {
  let h = 0; for (const ch of seed) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  const rnd = () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return bank.filter(i => i.subTopicId === subTopicId && i.tier === tier && i.status === 'approved')
    .map(i => ({ i, k: (seen.has(i.id) ? 1 : 0) + rnd() * 0.9 })).sort((a, b) => a.k - b.k).slice(0, TIER_SET).map(x => x.i);
}

/** How many questions each tier has for each sub-topic (tiers with none are hidden from students). */
export function tierCounts(bank: Item[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const i of bank) if (i.tier && i.status === 'approved') (out[i.subTopicId] ??= {})[i.tier] = (out[i.subTopicId]?.[i.tier] ?? 0) + 1;
  return out;
}

export interface SessionView {
  id: string; purpose: Purpose; title: string; feedback: boolean; total: number; answered: number; secondsLeft: number | null;
  finished: boolean; question: { itemId: string; stem: string; options: string[]; subTopic: string; level: number; tier: string | null; asked?: string } | null;
}

async function loadSession(q: Db, userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await q.query(
    `select id, purpose, level, sub_topic_id, item_ids, feedback, time_limit_s, score_pct, finished_at, tier, extract(epoch from now() - started_at)::int as age
     from test_session where id = $1 and student_id = $2 and purpose is not null`, [id, userId]);
  return r.rows[0] ?? null;
}

export async function sessionView(q: Db, userId: string, id: string): Promise<SessionView | null> {
  const s = await loadSession(q, userId, id);
  if (!s) return null;
  const c = await context(q, userId);
  const a = await q.query(`select count(*)::int as n from response where session_id = $1`, [id]);
  const answered = a.rows[0].n, total = s.item_ids.length;
  const item = !s.finished_at && answered < total ? c.allItems.find(i => i.id === s.item_ids[answered]) : null;
  const tierName = (t?: string | null) => (c.pack.tiers ?? []).find(x => x.id === t)?.name ?? null;
  const name = (sid: string) => c.subs.find(x => x.id === sid)?.name ?? '';
  const title = s.purpose === 'gate_mock' ? `Level ${s.level} gate mock` : s.purpose === 'full_mock' ? `Full mock at ${c.exam.name} depth`
    : s.purpose === 'final_mock' ? `Final ${c.exam.name} mock`
    : s.purpose === 'tier_practice' ? `${tierName(s.tier) ?? 'Practice'}: ${name(s.sub_topic_id)}`
    : `${PURPOSE_NAME[s.purpose as Purpose]}: ${name(s.sub_topic_id)}, level ${s.level}`;
  return {
    id, purpose: s.purpose, title, feedback: s.feedback, total, answered,
    secondsLeft: s.time_limit_s ? Math.max(0, s.time_limit_s - s.age) : null, finished: !!s.finished_at,
    question: item ? { itemId: item.id, stem: item.stem, options: item.options, subTopic: name(item.subTopicId), level: Math.min(c.pack.levels.length, Math.round(item.b)), tier: tierName(item.tier), asked: askedIn(item.tags) } : null,
  };
}

/** Records one answer. Only the next question of the session is accepted. */
export async function answerInSession(q: Db, userId: string, id: string, itemId: string, choice: number, confidence: Confidence, seconds: number) {
  const s = await loadSession(q, userId, id);
  if (!s || s.finished_at) throw new Error('session closed');
  if (s.time_limit_s && s.age > s.time_limit_s + 30) throw new Error('time is up');
  const a = await q.query(`select count(*)::int as n from response where session_id = $1`, [id]);
  if (s.item_ids[a.rows[0].n] !== itemId) throw new Error('not the current question');
  if (!['sure', 'unsure', 'guess'].includes(confidence) || !(choice >= 0 && choice < 4)) throw new Error('bad answer');
  const it = await q.query<{ answer_index: number; solution: string }>(`select answer_index, solution from item where id = $1`, [itemId]);
  const correct = choice === it.rows[0].answer_index;
  await q.query(`insert into response (student_id, session_id, item_id, correct, confidence, seconds, choice) values ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, id, itemId, correct, confidence, Math.max(0, Math.min(3600, Math.round(seconds))), choice]);
  return s.feedback ? { correct, answerIndex: it.rows[0].answer_index, solution: it.rows[0].solution } : { correct: null as boolean | null };
}

export interface SessionResult {
  title: string; purpose: Purpose; score: number; answered: number; total: number; passed: boolean | null; message: string;
  review: { id: string; stem: string; options: string[]; picked: number | null; answerIndex: number; solution: string; correct: boolean }[];
}

/** Ends a session: scores it, clears a step or a gate, logs study time and updates the ability estimates. */
export async function finishSession(q: Db, userId: string, id: string, date = todayIST()): Promise<void> {
  const s = await loadSession(q, userId, id);
  if (!s) throw new Error('unknown session');
  if (s.finished_at) return;
  const r = await q.query(`select correct, seconds from response where session_id = $1`, [id]);
  const total = s.item_ids.length, right = r.rows.filter(x => x.correct).length;
  const score = Math.round((100 * right) / total);
  await q.query(`update test_session set finished_at = now(), score_pct = $2 where id = $1`, [id, score]);
  const task = TASK_OF[s.purpose as Purpose];
  const t = task ? await today(q, userId, date) : null;
  const planned = t?.tasks.find(x => x.kind === task)?.minutes;
  const spent = Math.min(s.age, s.time_limit_s ?? s.age) / 60;
  if (r.rows.length) await logStudy(q, userId, date, task ?? 'mock', planned ?? spent);
  if (s.purpose === 'step_test' && stepPassed(score))
    await q.query(`insert into rung_done (student_id, sub_topic_id, level, done_on) values ($1, $2, $3, $4) on conflict do nothing`, [userId, s.sub_topic_id, s.level, date]);
  if (s.purpose === 'gate_mock' && score >= GATE_PASS_PCT) {
    const st = await getStudent(q, userId);
    await q.query(`insert into gate_pass (student_id, pack_id, level, passed_on, session_id) values ($1, $2, $3, $4, $5) on conflict do nothing`,
      [userId, st!.packId, s.level, date, id]);
  }
  if (r.rows.length) await recomputeAbility(q, userId, date);
}

export async function sessionResult(q: Db, userId: string, id: string): Promise<SessionResult | null> {
  const s = await loadSession(q, userId, id);
  if (!s || !s.finished_at) return null;
  const v = (await sessionView(q, userId, id))!;
  const c = await context(q, userId);
  const r = await q.query(`select item_id, correct, choice from response where session_id = $1 order by id`, [id]);
  const got = new Map(r.rows.map(x => [x.item_id as string, x as { correct: boolean; choice: number | null }]));
  const score = s.score_pct as number;
  // read the items directly: a question retired after review still shows in an old result
  const its = await q.query(`select id, stem, options, answer_index, solution from item where id = any($1::text[])`, [s.item_ids]);
  const byId = new Map(its.rows.map(x => [x.id as string, { id: x.id as string, stem: x.stem as string, options: x.options as string[], answerIndex: x.answer_index as number, solution: x.solution as string }]));
  let passed: boolean | null = null, message = '';
  if (s.purpose === 'step_test') {
    passed = stepPassed(score);
    message = passed ? 'Step cleared. Spaced revision of this step comes back 1, 7 and 30 days from today.'
      : score < 50 ? 'Below 50%. Read the notes again, practise once more, then retake the test.' : 'Close. Practise once more and retake the test.';
  } else if (s.purpose === 'gate_mock') {
    passed = score >= GATE_PASS_PCT;
    message = passed ? `Gate passed: level ${s.level} is confirmed.` : `Not passed yet. ${GATE_PASS_PCT}% is needed. Your plan keeps the weak sub-topics in focus.`;
  } else if (s.purpose === 'full_mock') {
    const th = await latestTheta(q, userId);
    message = `Readiness for ${c.exam.name} today: overall level ${overallLevel(c.subs, c.exam, th).toFixed(1)} of ${c.exam.targetLevel}.`;
  } else if (s.purpose === 'final_mock') {
    passed = score >= GATE_PASS_PCT;
    message = passed ? `Ready: ${score}% on the final ${c.exam.name} mock for this unit. Keep it sharp with full mocks until the exam.`
      : `${score}% on the final ${c.exam.name} mock. Review the solutions below, then use topic mocks on the weak sub-topics and try again.`;
  } else message = 'Your level estimates are updated.';
  return {
    title: v.title, purpose: s.purpose, score, answered: r.rows.length, total: s.item_ids.length, passed, message,
    review: s.item_ids.filter((iid: string) => byId.has(iid)).map((iid: string) => {
      const it = byId.get(iid)!;
      const g = got.get(iid);
      return { id: it.id, stem: it.stem, options: it.options, picked: g?.choice ?? null, answerIndex: it.answerIndex, solution: it.solution, correct: g?.correct ?? false };
    }),
  };
}

export async function testHistory(q: Db, userId: string, limit = 20) {
  const r = await q.query(
    `select t.id, t.purpose, t.level, s.name as sub, t.score_pct, to_char(t.finished_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as d
     from test_session t left join sub_topic s on s.id = t.sub_topic_id
     where t.student_id = $1 and t.finished_at is not null and t.purpose is not null order by t.finished_at desc limit $2`, [userId, limit]);
  return r.rows.map(x => ({ id: x.id as string, purpose: x.purpose as Purpose, level: x.level as number | null, sub: x.sub as string | null, score: x.score_pct as number, date: x.d as string }));
}

/** The final mock opens once the gate at the exam's level is passed. */
export async function finalMockUnlocked(q: Db, userId: string, targetLevel: number): Promise<boolean> {
  const r = await q.query(`select 1 from gate_pass where student_id = $1 and level >= $2 limit 1`, [userId, targetLevel]);
  return !!r.rowCount;
}
