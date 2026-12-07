// Daily loop, step tests, gates and reports against a real Postgres. Skipped when DATABASE_URL is not set.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, closeDb } from '../lib/db';
import { requestCode, verifyCode } from '../lib/otp';
import { saveProfile } from '../lib/students';
import { nextQuestion, answerQuestion, finishAssessment, latestSwot } from '../lib/assessment';
import { lockSwotAndPlan } from '../lib/planning';
import { today, markLearned, startSession, sessionView, answerInSession, finishSession, sessionResult, gatesPassed, rungsDone, todayIST } from '../lib/progress';
import { studentReport, shareReport, whatsappLink } from '../lib/reports';

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';
after(async () => { if (!skip) await closeDb(); });
const rnd = () => String(6000000000 + Math.floor(Math.random() * 3999999999)).slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function readyStudent(cls = 'Class 8', exam = 's8', sure = 1.5) {
  const phone = rnd();
  const { devCode } = await requestCode(db(), phone);
  const { userId } = await verifyCode(db(), phone, devCode!);
  await saveProfile(db(), userId, { name: 'Ravi Kumar', className: cls, examId: exam, examDate: inDays(300), weekdayHours: 1, weekendHours: 2,
    consentBy: 'parent', parentName: 'Sita', parentPhone: rnd(), whatsappOptIn: true });
  for (;;) {
    const { question } = await nextQuestion(db(), userId);
    if (!question) break;
    const k = await db().query(`select answer_index, b from item where id = $1`, [question.itemId]);
    const knows = Number(k.rows[0].b) <= sure;
    await answerQuestion(db(), userId, question.itemId, knows ? k.rows[0].answer_index : (k.rows[0].answer_index + 1) % 4, 'sure', 20);
  }
  await finishAssessment(db(), userId);
  const sw = await latestSwot(db(), userId);
  await lockSwotAndPlan(db(), userId, Object.fromEntries(sw!.rows.map(r => [r.subTopicId, { agree: true }])), todayIST());
  return userId;
}

/** Answers every question in a session, right or wrong, then finishes it. */
async function runSession(userId: string, id: string, right: boolean) {
  for (;;) {
    const v = (await sessionView(db(), userId, id))!;
    if (!v.question) break;
    const k = await db().query(`select answer_index from item where id = $1`, [v.question.itemId]);
    const r = await answerInSession(db(), userId, id, v.question.itemId, right ? k.rows[0].answer_index : (k.rows[0].answer_index + 1) % 4, 'sure', 30);
    if (v.feedback) assert.equal(r.correct, right); else assert.equal(r.correct, null, 'tests give no answer until the end');
  }
  await finishSession(db(), userId, id);
  return (await sessionResult(db(), userId, id))!;
}

test('daily loop: learn, practise, pass the step test, then the next step comes up', { skip }, async () => {
  const userId = await readyStudent();
  const t = (await today(db(), userId))!;
  assert.ok(t.focus, 'there is a step to work on');
  assert.deepEqual(t.tasks.map(x => x.kind), ['learn', 'practice', 'test', 'revise']);
  assert.ok(t.note, 'every step has a note');
  assert.ok(t.example && t.example.options.length === 4);
  assert.ok(t.tasks.every(x => !x.done));

  await markLearned(db(), userId);
  const prac = await startSession(db(), userId, 'practice');
  const pv = (await sessionView(db(), userId, prac))!;
  assert.equal(pv.total, 5);
  assert.ok(pv.feedback);
  await assert.rejects(answerInSession(db(), userId, prac, 'not-the-current-one', 0, 'sure', 5), /current question/);
  const pr = await runSession(userId, prac, true);
  assert.equal(pr.score, 100);

  const test1 = await startSession(db(), userId, 'step_test');
  const sv = (await sessionView(db(), userId, test1))!;
  assert.equal(sv.total, 8);
  assert.equal(sv.secondsLeft! > 700, true);
  const tr = await runSession(userId, test1, true);
  assert.equal(tr.passed, true);
  assert.ok(tr.review.every(x => x.correct && x.picked === x.answerIndex));
  const done = await rungsDone(db(), userId);
  assert.ok(done[`${t.focus!.subTopicId}:${t.focus!.level}`], 'step recorded');

  const t2 = (await today(db(), userId))!;
  assert.notDeepEqual([t2.focus?.subTopicId, t2.focus?.level], [t.focus!.subTopicId, t.focus!.level], 'focus moved on');
  assert.deepEqual(t2.tasks.filter(x => x.done).map(x => x.kind).sort(), ['learn', 'practice', 'test']);
  assert.equal(t2.revise?.subTopicId, t.focus!.subTopicId);

  const fail = await runSession(userId, await startSession(db(), userId, 'step_test'), false);
  assert.equal(fail.passed, false);
  assert.match(fail.message, /Below 50%/);

  // another student cannot open this session
  const other = await readyStudent('Class 11', 'jm', 6);
  assert.equal(await sessionView(db(), other, test1), null);
});

test('mocks: gate pass at 75%, topic and full mocks, history', { skip }, async () => {
  const userId = await readyStudent('Class 9', 's10', 3.5);
  const gate = await runSession(userId, await startSession(db(), userId, 'gate_mock'), true);
  assert.equal(gate.passed, true);
  const gates = await gatesPassed(db(), userId);
  assert.equal(gates.length, 1);
  const sub = (await db().query(`select sub_topic_id from exam_weight where exam_id = 's10' limit 1`)).rows[0].sub_topic_id;
  const topic = await startSession(db(), userId, 'topic_mock', { subTopicId: sub });
  assert.equal((await sessionView(db(), userId, topic))!.total, 10);
  await runSession(userId, topic, false);
  const full = await runSession(userId, await startSession(db(), userId, 'full_mock'), true);
  assert.match(full.message, /Readiness for/);
  await assert.rejects(startSession(db(), userId, 'topic_mock', { subTopicId: 'nope' }), /unknown sub-topic/);
});

test('report: study time, tests, parent message and WhatsApp link', { skip }, async () => {
  const userId = await readyStudent();
  await markLearned(db(), userId);
  await runSession(userId, await startSession(db(), userId, 'step_test'), true);
  const r = (await studentReport(db(), userId, 7))!;
  assert.ok(r.report.studiedMinutes > 0);
  assert.ok(r.report.plannedMinutes > 0);
  assert.equal(r.report.testsTaken, 1);
  assert.equal(r.report.avgScorePct, 100);
  assert.equal(r.report.stepsCleared, 1);
  assert.match(r.text, /^Ravi’s Sets, Relations and Functions report, this week/);
  assert.match(r.text, /Tests: 1 taken, average 100%/);
  assert.ok(r.parentPhone?.startsWith('+91'));
  const link = whatsappLink(r.parentPhone, r.text);
  assert.ok(link.startsWith(`https://wa.me/91`));
  assert.equal(decodeURIComponent(link.split('?text=')[1]), r.text);
  await shareReport(db(), userId, 7);
  const saved = await db().query(`select parent_text, sent_whatsapp_at, writer from report where student_id = $1`, [userId]);
  assert.equal(saved.rows[0].parent_text, r.text);
  assert.equal(saved.rows[0].writer, 'template');
  assert.ok(saved.rows[0].sent_whatsapp_at);
});
