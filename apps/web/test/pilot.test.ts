// Pilot feedback, team dashboard, question review, final mock and replanning. Needs DATABASE_URL.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, closeDb } from '../lib/db';
import { requestCode, verifyCode } from '../lib/otp';
import { saveProfile } from '../lib/students';
import { nextQuestion, answerQuestion, finishAssessment, latestSwot } from '../lib/assessment';
import { lockSwotAndPlan, activePlan, replan } from '../lib/planning';
import { startSession, sessionView, answerInSession, finishSession, sessionResult, finalMockUnlocked, today, todayIST } from '../lib/progress';
import { rateSwot, rateStep, flagItem, stepToRate } from '../lib/feedback';
import { isAdmin, pilotMetrics, reviewQueue, reviewItem, studentList } from '../lib/admin';
import { clearPackCache, loadPack } from '../lib/curriculum';

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';
after(async () => { if (!skip) await closeDb(); });
const rnd = () => String(6000000000 + Math.floor(Math.random() * 3999999999)).slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function login(phone = rnd()) {
  const { devCode } = await requestCode(db(), phone);
  return (await verifyCode(db(), phone, devCode!)).userId;
}
async function ready(cls: string, exam: string, sure: number) {
  const userId = await login();
  await saveProfile(db(), userId, { name: 'Test Student', className: cls, examId: exam, examDate: inDays(300), weekdayHours: 1, weekendHours: 2,
    consentBy: 'parent', parentName: 'P', parentPhone: rnd(), whatsappOptIn: false });
  for (;;) {
    const { question } = await nextQuestion(db(), userId);
    if (!question) break;
    const k = await db().query(`select answer_index, b from item where id = $1`, [question.itemId]);
    await answerQuestion(db(), userId, question.itemId, Number(k.rows[0].b) <= sure ? k.rows[0].answer_index : (k.rows[0].answer_index + 1) % 4, 'sure', 20);
  }
  await finishAssessment(db(), userId);
  const sw = await latestSwot(db(), userId);
  await lockSwotAndPlan(db(), userId, Object.fromEntries(sw!.rows.map(r => [r.subTopicId, { agree: true }])), todayIST());
  return userId;
}
async function run(userId: string, id: string, right: boolean) {
  for (;;) {
    const v = (await sessionView(db(), userId, id))!;
    if (!v.question) break;
    const k = await db().query(`select answer_index from item where id = $1`, [v.question.itemId]);
    await answerInSession(db(), userId, id, v.question.itemId, right ? k.rows[0].answer_index : (k.rows[0].answer_index + 1) % 4, 'sure', 30);
  }
  await finishSession(db(), userId, id);
  return (await sessionResult(db(), userId, id))!;
}

test('feedback: SWOT accuracy, step rating prompt, question flags', { skip }, async () => {
  const u = await ready('Class 8', 's8', 1.5);
  await rateSwot(db(), u, 5);
  await assert.rejects(rateSwot(db(), u, 7), /1 to 5/);
  assert.equal(await stepToRate(db(), u), null, 'nothing cleared yet');
  const t = (await today(db(), u))!;
  const res = await run(u, await startSession(db(), u, 'step_test'), true);
  assert.equal(res.passed, true);
  const step = (await stepToRate(db(), u))!;
  assert.deepEqual([step.subTopicId, step.level], [t.focus!.subTopicId, t.focus!.level]);
  await rateStep(db(), u, step.subTopicId, step.level, 4, 'clear notes');
  assert.equal(await stepToRate(db(), u), null);
  const seen = res.review[0].id;
  await flagItem(db(), u, seen, 'unclear', 'what does n() mean');
  await flagItem(db(), u, seen, 'unclear');   // a second report from the same student is ignored
  const n = await db().query(`select count(*)::int n from item_review where item_id = $1 and verdict = 'student_flag'`, [seen]);
  assert.equal(n.rows[0].n, 1);
  await assert.rejects(flagItem(db(), u, 'srf-comp-u999', 'other'), /not seen/);
});

test('team view: admin check, metrics, review hides or retires flagged questions', { skip }, async () => {
  const adminPhone = rnd();
  const admin = await login(adminPhone);
  const u = await ready('Class 9', 's10', 3.5);
  assert.equal(await isAdmin(db(), admin), false, 'no ADMIN_PHONES yet');
  process.env.ADMIN_PHONES = `${adminPhone}, 99999`;
  assert.equal(await isAdmin(db(), admin), true);
  assert.equal(await isAdmin(db(), u), false);
  const { metrics, counts } = await pilotMetrics(db());
  assert.ok(counts.signedUp >= 1);
  assert.ok(metrics.find(m => m.label === 'Sign-up completed'));
  assert.equal(metrics.length, 11);
  assert.ok((await studentList(db())).length >= 1);

  const res = await run(u, await startSession(db(), u, 'topic_mock', { subTopicId: 'maths-srf.venn' }), false);
  const [a, b] = res.review;
  await flagItem(db(), u, a.id, 'wrong_answer');
  await flagItem(db(), u, b.id, 'typo');
  const q = await reviewQueue(db(), { flagged: true });
  assert.ok(q.some(x => x.id === a.id && x.flags.length === 1 && x.served >= 1));
  await reviewItem(db(), admin, a.id, 'fix', 'distractor equals answer');
  await reviewItem(db(), admin, b.id, 'approve');
  clearPackCache();
  const { items } = await loadPack(db());
  assert.ok(!items.some(i => i.id === a.id), 'fixed question hidden from students');
  assert.ok(items.some(i => i.id === b.id));
  const after = await reviewQueue(db(), { flagged: true });
  assert.ok(!after.some(x => x.id === b.id), 'approved question leaves the flagged list');
  // the old result still shows the hidden question
  assert.ok((await sessionResult(db(), u, (await db().query(`select id from test_session where student_id = $1 and purpose = 'topic_mock'`, [u])).rows[0].id))!.review.some(x => x.id === a.id));
  await reviewItem(db(), admin, a.id, 'approve');
  delete process.env.ADMIN_PHONES;
});

test('final mock unlocks with the target-level gate; replan starts from today', { skip }, async () => {
  const u = await ready('Class 8', 's8', 1.5);
  assert.equal(await finalMockUnlocked(db(), u, 3), false);
  await assert.rejects(startSession(db(), u, 'final_mock'), /locked/);
  await db().query(`insert into gate_pass (student_id, pack_id, level, passed_on) values ($1, 'maths-srf', 3, $2)`, [u, todayIST()]);
  assert.equal(await finalMockUnlocked(db(), u, 3), true);
  const fin = await run(u, await startSession(db(), u, 'final_mock'), true);
  assert.equal(fin.passed, true);
  assert.match(fin.title, /Final .* mock/);

  const before = (await activePlan(db(), u))!;
  await run(u, await startSession(db(), u, 'step_test'), true);
  await replan(db(), u, todayIST());
  const afterPlan = (await activePlan(db(), u))!;
  assert.notEqual(afterPlan.id, before.id);
  assert.equal(afterPlan.start, todayIST());
  assert.ok(afterPlan.plan.rungs.length < before.plan.rungs.length, 'cleared steps and stronger levels drop out');
});
