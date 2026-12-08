// Lessons, formula sheets and tier practice against a real Postgres. Skipped when DATABASE_URL is not set.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, closeDb } from '../lib/db';
import { requestCode, verifyCode } from '../lib/otp';
import { saveProfile } from '../lib/students';
import { getLesson, formulaSheets, loadPack, clearPackCache } from '../lib/curriculum';
import { startSession, sessionView, answerInSession, finishSession, sessionResult, today, tierCounts } from '../lib/progress';
import { narration, speakable, type Lesson } from '../lib/lesson';

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';
after(async () => { if (!skip) await closeDb(); });
const rnd = () => String(6000000000 + Math.floor(Math.random() * 3999999999)).slice(0, 10);

test('narration reads maths as words', () => {
  assert.equal(speakable('n(A ∪ B) = n(A) + n(B) − n(A ∩ B)'), 'n of A union B equals n of A plus n of B minus n of A intersection B');
  assert.match(speakable('{x : x ∈ N, x < 6}'), /the set of all x such that x belongs to N, x less than 6/);
  assert.match(speakable('f⁻¹(9) = −2'), /f inverse 9 equals minus 2/);
  const l: Lesson = { subTopicId: 's', level: 1, title: 'T', intro: 'Hello.', sections: [{ heading: 'H', body: ['Body text here.'], diagram: { type: 'venn1', label: 'A', caption: 'A circle.' } }],
    examples: [{ problem: 'P?', steps: ['one', 'two'], answer: '3' }], keyNotes: ['k1'], applications: [{ title: 'App', text: 'Used here.' }] };
  const ids = narration(l).map(c => c.id);
  assert.deepEqual(ids, ['intro', 's0', 's0d', 'e0', 'e0s0', 'e0s1', 'e0a', 'keys', 'apps', 'end']);
});

test('every step a student can be planned on has a full lesson, and every sub-topic a formula sheet', { skip }, async () => {
  clearPackCache();
  const { pack } = await loadPack(db());
  for (const s of pack.subTopics) for (let L = s.minLevel; L <= (s.maxLevel ?? pack.levels.length); L++) {
    const l = await getLesson(db(), s.id, L);
    assert.ok(l, `lesson for ${s.id} level ${L}`);
    assert.equal(l!.level, L, `exact level for ${s.id} ${L}`);
    assert.ok(l!.examples.length >= 2 && l!.keyNotes.length >= 3 && (l!.sections.some(x => x.diagram) || l!.examples.some(x => x.diagram)));
  }
  const sheets = await formulaSheets(db(), pack.subTopics.map(s => s.id));
  assert.equal(sheets.length, pack.subTopics.length);
});

test('tier practice: five tiers, challenge kept out of the engine, sessions with feedback', { skip }, async () => {
  clearPackCache();
  const { pack, items, allItems } = await loadPack(db());
  assert.deepEqual((pack.tiers ?? []).map(t => t.id), ['board', 'topic', 'main', 'adv', 'challenge']);
  assert.ok(items.every(i => i.tier !== 'challenge'), 'engine never sees challenge questions');
  assert.ok(allItems.some(i => i.tier === 'challenge'));
  const counts = tierCounts(allItems);
  const comp = Object.keys(counts).find(k => k.endsWith('.comp'))!;
  for (const t of ['board', 'topic', 'main', 'adv', 'challenge']) assert.ok((counts[comp][t] ?? 0) >= 5, `comp has 5+ ${t} questions`);

  const phone = rnd();
  const { devCode } = await requestCode(db(), phone);
  const { userId } = await verifyCode(db(), phone, devCode!);
  await saveProfile(db(), userId, { name: 'Asha', className: 'Class 12', examId: 'ja', examDate: new Date(Date.now() + 300 * 864e5).toISOString().slice(0, 10),
    weekdayHours: 2, weekendHours: 4, consentBy: 'parent', parentName: 'P', parentPhone: rnd(), whatsappOptIn: false });
  const id = await startSession(db(), userId, 'tier_practice', { subTopicId: comp, tier: 'challenge' });
  const v = (await sessionView(db(), userId, id))!;
  assert.equal(v.total, 5);
  assert.ok(v.feedback);
  assert.match(v.title, /^Most challenging: /);
  assert.equal(v.question!.tier, 'Most challenging');
  const r = await answerInSession(db(), userId, id, v.question!.itemId, 0, 'sure', 30);
  assert.ok(typeof r.correct === 'boolean' && 'solution' in r);
  await finishSession(db(), userId, id);
  const res = (await sessionResult(db(), userId, id))!;
  assert.equal(res.total, 5);
  await assert.rejects(startSession(db(), userId, 'tier_practice', { subTopicId: comp, tier: 'nope' }), /unknown tier/);
  assert.equal(await today(db(), userId), null, 'no plan yet, so no today view');
});
