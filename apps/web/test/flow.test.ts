// Runs against a real Postgres with db/schema.sql and the seed loaded. Skipped when DATABASE_URL is not set.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, closeDb } from '../lib/db';
import { requestCode, verifyCode, OtpError, MAX_ATTEMPTS } from '../lib/otp';
import { validateProfile, saveProfile, getStudent, ValidationError, type ProfileInput } from '../lib/students';
import { nextQuestion, answerQuestion, finishAssessment, latestSwot, hasFinishedDiagnostic } from '../lib/assessment';
import { lockSwotAndPlan, activePlan } from '../lib/planning';
import { nextStep } from '../lib/nav';

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';
after(async () => { if (!skip) await closeDb(); });

const rnd = () => String(6000000000 + Math.floor(Math.random() * 3999999999)).slice(0, 10);
const reason = (r: OtpError['reason']) => (e: unknown) => e instanceof OtpError && e.reason === r;

async function login(phone = rnd()) {
  const { devCode } = await requestCode(db(), phone);
  assert.match(devCode!, /^\d{6}$/);
  return { phone, ...(await verifyCode(db(), phone, devCode!)) };
}

const today = new Date();
const inDays = (n: number) => new Date(today.getTime() + n * 864e5).toISOString().slice(0, 10);
const profile = (o: Partial<ProfileInput> = {}): ProfileInput => ({
  name: 'Asha', className: 'Class 11', examId: 'jm', examDate: inDays(420), weekdayHours: 1.5, weekendHours: 3,
  consentBy: 'parent', parentName: 'Ravi', parentPhone: rnd(), whatsappOptIn: true, ...o,
});

test('OTP: login creates the user once, codes are single use', { skip }, async () => {
  const a = await login();
  assert.equal(a.onboarded, false);
  await assert.rejects(verifyCode(db(), a.phone, '000000'), reason('expired'));
  const later = new Date(Date.now() + 60_000);
  const { devCode } = await requestCode(db(), a.phone, later);
  const b = await verifyCode(db(), a.phone, devCode!, later);
  assert.equal(b.userId, a.userId);
});

test('OTP: resend wait, hourly limit, wrong-code lockout, expiry', { skip }, async () => {
  const phone = rnd(), t0 = Date.now();
  await requestCode(db(), phone, new Date(t0));
  await assert.rejects(requestCode(db(), phone, new Date(t0 + 5_000)), reason('too_soon'));
  for (let i = 1; i < 5; i++) await requestCode(db(), phone, new Date(t0 + i * 60_000));
  await assert.rejects(requestCode(db(), phone, new Date(t0 + 6 * 60_000)), reason('too_many_requests'));

  const p2 = rnd();
  const { devCode } = await requestCode(db(), p2);
  const wrong = devCode === '123456' ? '654321' : '123456';
  for (let i = 1; i < MAX_ATTEMPTS; i++) await assert.rejects(verifyCode(db(), p2, wrong), reason('wrong_code'));
  await assert.rejects(verifyCode(db(), p2, wrong), reason('too_many_attempts'));
  await assert.rejects(verifyCode(db(), p2, devCode!), reason('too_many_attempts'));

  const p3 = rnd();
  const c3 = await requestCode(db(), p3);
  await assert.rejects(verifyCode(db(), p3, c3.devCode!, new Date(Date.now() + 11 * 60_000)), reason('expired'));
  await assert.rejects(requestCode(db(), '12345'), reason('invalid_phone'));
});

test('profile validation', { skip }, async () => {
  assert.deepEqual(await validateProfile(db(), profile()), {});
  const e = await validateProfile(db(), profile({ name: ' ', className: 'Class 3', examId: 'x', examDate: inDays(3), weekdayHours: 0 }));
  assert.deepEqual(Object.keys(e).sort(), ['className', 'examDate', 'examId', 'name', 'weekdayHours']);
  const minor = await validateProfile(db(), profile({ consentBy: 'self_adult' }));
  assert.ok(minor.consentBy);
  assert.deepEqual(await validateProfile(db(), profile({ className: 'Graduate', examId: 'ca', consentBy: 'self_adult', parentPhone: undefined })), {});
  const noParent = await validateProfile(db(), profile({ parentName: '', parentPhone: '12' }));
  assert.ok(noParent.parentName && noParent.parentPhone);
  const u = await login();
  await assert.rejects(saveProfile(db(), u.userId, profile({ name: '' })), ValidationError);
});

for (const [cls, exam, sure] of [['Class 11', 'jm', 6], ['Class 6', 's6', 1.5], ['Class 9', 's10', 3.5]] as const) {
  test(`full journey: ${cls} student aiming for ${exam}`, { skip }, async () => {
    const u = await login();
    assert.equal(await nextStep(db(), u.userId), '/onboarding');
    await saveProfile(db(), u.userId, profile({ className: cls, examId: exam }));
    const s = await getStudent(db(), u.userId);
    assert.equal(s?.className, cls);
    const parent = await db().query(`select whatsapp_opt_in from parent_link where student_id = $1`, [u.userId]);
    assert.equal(parent.rows[0].whatsapp_opt_in, true);
    assert.equal(await nextStep(db(), u.userId), '/assessment');

    // A simulated student who knows everything up to level `sure`.
    const seen = new Set<string>();
    let n = 0;
    for (;;) {
      const { question, progress } = await nextQuestion(db(), u.userId);
      if (!question) break;
      assert.equal(progress.answered, n);
      assert.ok(!seen.has(question.itemId), 'no repeats');
      assert.ok(!('answerIndex' in question), 'answer not sent to the browser');
      seen.add(question.itemId);
      const key = await db().query(`select answer_index, b from item where id = $1`, [question.itemId]);
      const knows = Number(key.rows[0].b) <= sure;
      const choice = knows ? key.rows[0].answer_index : (key.rows[0].answer_index + 1) % 4;
      const r = await answerQuestion(db(), u.userId, question.itemId, choice, knows ? 'sure' : 'guess', 30);
      assert.equal(r.correct, knows);
      n++;
      assert.ok(n < 80, 'diagnostic ends');
    }
    assert.ok(n >= 8, `asked ${n}`);
    await assert.rejects(answerQuestion(db(), u.userId, [...seen][0], 0, 'sure', 5));
    await finishAssessment(db(), u.userId);
    assert.ok(await hasFinishedDiagnostic(db(), u.userId));
    assert.equal(await nextStep(db(), u.userId), '/swot');

    const sw = await latestSwot(db(), u.userId);
    assert.ok(sw && sw.rows.length > 0 && !sw.lockedAt);
    const review = Object.fromEntries(sw.rows.map((r, i) => [r.subTopicId, { agree: i % 2 === 0, rating: 4, covered: i === 0 }]));
    await lockSwotAndPlan(db(), u.userId, review);
    const locked = await latestSwot(db(), u.userId);
    assert.ok(locked?.lockedAt);
    const plan = await activePlan(db(), u.userId);
    assert.ok(plan && plan.plan.weeks.length > 0);
    assert.equal(await nextStep(db(), u.userId), '/today');
  });
}
