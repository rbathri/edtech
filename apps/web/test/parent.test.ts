// Parent message rewrite: uses a fake writer, so no API key or network is needed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeParentMessage, type Writer } from '../lib/parentMessage';
import { db, closeDb } from '../lib/db';
import { requestCode, verifyCode } from '../lib/otp';
import { saveProfile } from '../lib/students';
import { parentMessageFor, shareReport } from '../lib/reports';

const template = 'Asha’s report, this week (7 Dec 2026)\nEffort: studied 1 h 40 min of 2 h planned (83%).\nProgress: level 1.2 → 1.4 of the 3 needed.';
const fake = (text: string | null): Writer & { calls: number } => {
  const f = (async () => { f.calls++; return { text, model: "claude-opus-5-5" }; }) as unknown as Writer & { calls: number };
  f.calls = 0; return f;
};

test('rewrite is used when every number matches the template', async () => {
  const hi = 'आशा ने इस हफ़्ते योजना के 2 h में से 1 h 40 min पढ़ाई की (83%)। स्तर 1.2 से 1.4 हुआ, लक्ष्य 3 है।';
  const m = await writeParentMessage(template, 'Hindi', fake(hi));
  assert.deepEqual([m.text, m.lang, m.writer], [hi, 'Hindi', 'claude-opus-5-5']);
});

test('falls back to the template on a changed number, an empty reply, an error, or no key', async () => {
  const changed = await writeParentMessage(template, 'Hindi', fake('आशा ने 100 मिनट पढ़ाई की (83%)।'));
  assert.equal(changed.text, template); assert.equal(changed.writer, 'template'); assert.match(changed.note!, /changed a number/);
  assert.equal((await writeParentMessage(template, 'Tamil', fake(null))).text, template);
  const boom: Writer = async () => { throw new Error('network'); };
  assert.equal((await writeParentMessage(template, 'Marathi', boom)).text, template);
  const noKey = await writeParentMessage(template, 'Hindi', null);
  assert.equal(noKey.lang, 'English'); assert.match(noKey.note!, /API key/);
  assert.equal((await writeParentMessage(template, 'English', null)).writer, 'template');
});

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';
after(async () => { if (!skip) await closeDb(); });

test('stored messages are reused for the same numbers on the same day', { skip }, async () => {
  const phone = String(6000000000 + Math.floor(Math.random() * 3999999999)).slice(0, 10);
  const { devCode } = await requestCode(db(), phone);
  const { userId } = await verifyCode(db(), phone, devCode!);
  await saveProfile(db(), userId, { name: 'Meera Iyer', className: 'Class 7', examId: 's7', examDate: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10),
    weekdayHours: 1, weekendHours: 2, consentBy: 'parent', parentName: 'Lakshmi', parentPhone: '9' + phone.slice(1), whatsappOptIn: true });
  const base = (await parentMessageFor(db(), userId, 7, 'English')).message.text;
  const ta = `மீரா: ${base.match(/\d+/g)!.join(' ')}`;
  const w = fake(ta);
  const a = await parentMessageFor(db(), userId, 7, 'Tamil', undefined, w);
  const b = await parentMessageFor(db(), userId, 7, 'Tamil', undefined, w);
  assert.equal(a.message.text, ta); assert.equal(b.message.text, ta);
  assert.equal(w.calls, 1, 'Claude asked once');
  const s = await shareReport(db(), userId, 7, 'Tamil', undefined, w);
  assert.equal(w.calls, 1);
  assert.equal(decodeURIComponent(s.link.split('?text=')[1]), ta);
  const rows = await db().query(`select lang, writer, sent_whatsapp_at from report where student_id = $1 order by created_at`, [userId]);
  assert.deepEqual(rows.rows.map(r => [r.lang, r.writer, !!r.sent_whatsapp_at]), [['English', 'template', false], ['Tamil', 'claude-opus-5-5', true]]);
});
