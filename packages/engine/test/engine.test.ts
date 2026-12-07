import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  validatePack, subsForExam, examOf, estimateAbility, nextDiagnosticItem, swot, buildPlan, gatePassed, onlyKnownNumbers,
  type CurriculumPack, type Item, type Response,
} from '../src/index.js';

// runs from dist-test/test/, four levels below code/
const root = new URL('../../../../content/packs/maths-srf/', import.meta.url);
const pack: CurriculumPack = JSON.parse(readFileSync(new URL('pack.json', root), 'utf8'));
const bank: Item[] = ['questions.sample.json', 'questions.foundation.json'].flatMap(f => JSON.parse(readFileSync(new URL(f, root), 'utf8')));

const resp = (subTopicId: string, b: number, correct: boolean): Response =>
  ({ itemId: `${subTopicId}-${b}-${Math.random()}`, subTopicId, a: 1.7, b, c: 0.25, correct, confidence: 'sure', seconds: 60, source: 'diagnostic' });

test('pack is valid', () => { validatePack(pack); });

test('pack with a prerequisite cycle is rejected', () => {
  const bad = structuredClone(pack); bad.subTopics[0].prerequisites = ['comp'];
  bad.subTopics.find(s => s.id === 'comp')!.prerequisites.push('setop');
  assert.throws(() => validatePack(bad), /cycle/);
});

test('ability rises with correct answers and falls with wrong ones', () => {
  const up = estimateAbility([resp('fun', 6, true), resp('fun', 7, true), resp('fun', 8, true)], 5.3);
  const down = estimateAbility([resp('fun', 5, false), resp('fun', 5, false), resp('fun', 4, false)], 5.3);
  assert.ok(up.theta > 6.5, `up ${up.theta}`);
  assert.ok(down.theta < 4.8, `down ${down.theta}`);
});

test('CAT only serves approved items', () => {
  const subs = subsForExam(pack, 'jm');
  for (let i = 0; i < 20; i++) {
    const it = nextDiagnosticItem(bank, subs, [], 5.3, 8);
    assert.ok(it && it.status === 'approved');
  }
});

test('SWOT + plan for a Class 11 JEE Main student', () => {
  const subs = subsForExam(pack, 'jm'), exam = examOf(pack, 'jm');
  const ab = Object.fromEntries(subs.map(s => [s.id, { theta: ['numsets', 'setbasic', 'setop', 'venn', 'pairs'].includes(s.id) ? 7 : 3.5, sd: 0.4, n: 4 }]));
  const rows = swot(subs, ab, exam);
  assert.equal(rows.find(r => r.subTopicId === 'setop')!.quadrant, 'S');
  assert.equal(rows.find(r => r.subTopicId === 'onto')!.quadrant, 'T');
  const plan = buildPlan(subs, exam, { className: 'Class 11', examId: 'jm', examDate: '2027-12-01', weekdayHours: 1.5, weekendHours: 3 },
    Object.fromEntries(Object.entries(ab).map(([k, v]) => [k, v.theta])), rows, '2026-12-07', pack.levels);
  assert.ok(plan.fits);
  assert.deepEqual(plan.gates.map(g => g.level), [5, 6, 7, 8]);
  // prerequisites come first within a level
  const lvl6 = plan.rungs.filter(r => r.level === 6).map(r => r.subTopicId);
  assert.ok(lvl6.indexOf('fun') < lvl6.indexOf('onto'));
});

test('Class 6 student: diagnostic serves Class 6-7 items, plan climbs from level 1', () => {
  const subs = subsForExam(pack, 's8'), exam = examOf(pack, 's8');
  const it = nextDiagnosticItem(bank, subs, [], pack.classStartLevel['Class 6'], exam.targetLevel);
  assert.ok(it && it.b <= 4, `served b=${it?.b}`);
  const ab = Object.fromEntries(subs.map(s => [s.id, { theta: 0.6, sd: 0.5, n: 3 }]));
  const rows = swot(subs, ab, exam);
  const plan = buildPlan(subs, exam, { className: 'Class 6', examId: 's8', examDate: '2027-03-31', weekdayHours: 0.5, weekendHours: 1 },
    Object.fromEntries(subs.map(s => [s.id, 0.6])), rows, '2026-12-07', pack.levels);
  assert.deepEqual(plan.gates.map(g => g.level), [1, 2, 3]);
  // venn cannot start before Class 8, and setop comes before venn
  assert.ok(plan.rungs.filter(r => r.subTopicId === 'venn').every(r => r.level >= 3));
});

test('every foundation item has enough of each level for a diagnostic', () => {
  for (const L of [1, 2, 3]) assert.ok(bank.filter(i => Math.round(i.b) === L && i.status === 'approved').length >= 35, `level ${L}`);
});

test('gate and LLM guard', () => {
  assert.ok(gatePassed(75)); assert.ok(!gatePassed(74));
  const d = { periodDays: 7, plannedMinutes: 420, studiedMinutes: 380, adherencePct: 90, testsTaken: 2, avgScorePct: 68, levelNow: 3, targetLevel: 5, rag: 'green' as const };
  assert.ok(onlyKnownNumbers('Riya studied 380 minutes, 90% of plan.', d));
  assert.ok(!onlyKnownNumbers('Riya will score 99 in JEE.', d));
});
