import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  validatePack, subsForExam, examOf, estimateAbility, nextDiagnosticItem, expectedDiagnosticLength, DEFAULT_CAT, swot, buildPlan, gatePassed, onlyKnownNumbers,
  type CurriculumPack, type Item, type Response,
} from '../src/index.js';

// runs from dist-test/test/, four levels below code/
const root = new URL('../../../../content/packs/maths-srf/', import.meta.url);
const pack: CurriculumPack = JSON.parse(readFileSync(new URL('pack.json', root), 'utf8'));
const bank: Item[] = ['questions.sample.json', 'questions.foundation.json', 'questions.upper.json', 'questions.class9.json'].flatMap(f => JSON.parse(readFileSync(new URL(f, root), 'utf8')));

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

test('daily loop: focus step, plan status, revision and step test picks', async () => {
  const { focusRung, planStatus, revisionPick, stepTestWants, pickItems, rungKey, dailyMinutes, gateMockWants, fullMockWants } = await import('../src/index.js');
  const subs = subsForExam(pack, 's8'), exam = examOf(pack, 's8');
  const base = Object.fromEntries(subs.map(s => [s.id, 1.2]));
  const rows = swot(subs, Object.fromEntries(subs.map(s => [s.id, { theta: 1.2, sd: 0.4, n: 4 }])), exam);
  const plan = buildPlan(subs, exam, { className: 'Class 8', examId: 's8', examDate: '2027-12-01', weekdayHours: 1, weekendHours: 2 }, base, rows, '2026-12-07', pack.levels);
  const f0 = focusRung(plan, {}, base)!;
  assert.equal(f0, plan.rungs[0]);
  const done = { [rungKey(f0.subTopicId, f0.level)]: '2026-12-08' };
  const f1 = focusRung(plan, done, base)!;
  assert.equal(f1, plan.rungs[1]);
  assert.equal(planStatus(plan, '2026-12-07', '2026-12-09', f1).stepsAhead >= 0, true);
  assert.deepEqual(revisionPick(done, '2026-12-09', f1, subs), { subTopicId: f0.subTopicId, level: f0.level, why: 'learned 1 day ago' });
  const s = subs.find(x => x.id === f1.subTopicId)!;
  const wants = stepTestWants(s, f1.level);
  assert.equal(wants.length, 8);
  assert.ok(wants.every(w => w.level >= s.minLevel && w.level <= (s.maxLevel ?? 9)));
  const picked = pickItems(bank, wants, new Set(), 'seed');
  assert.equal(new Set(picked.map(i => i.id)).size, picked.length);
  assert.deepEqual(pickItems(bank, wants, new Set(), 'seed').map(i => i.id), picked.map(i => i.id), 'same seed, same picks');
  assert.equal(dailyMinutes('2026-12-12', 1, 2), 102); // Saturday: 2 h less 15%
  assert.equal(dailyMinutes('2026-12-08', 1, 2), 51);
  assert.equal(gateMockWants(subs, 3).length, subs.length * 2);
  assert.ok(fullMockWants(subs, exam).every(w => w.level <= exam.targetLevel));
});

test('report: numbers, status and parent text', async () => {
  const { buildReport, parentReportText } = await import('../src/index.js');
  const r = buildReport({ periodDays: 7, plannedMinutes: 400, studiedMinutes: 340, tests: [{ score: 80 }, { score: 70 }], stepsCleared: 2,
    levelFrom: 5.31, levelNow: 5.78, targetLevel: 8, gains: [{ name: 'Relations', gain: 0.6 }, { name: 'Functions', gain: 0.2 }],
    weakest: { name: 'Functions', mastery: 55 }, daysSinceStudy: 0, stepsBehind: 0 });
  assert.equal(r.adherencePct, 85);
  assert.equal(r.avgScorePct, 75);
  assert.equal(r.rag, 'green');
  assert.equal(r.highlight, 'Relations improved by 0.6 levels.');
  const text = parentReportText('Asha', 'Sets, Relations and Functions', 'JEE Main', '7 Dec 2026', r);
  assert.match(text, /studied 5 h 40 min of 6 h 40 min planned \(85%\)/);
  assert.match(text, /level 5.3 → 5.8 of the 8 needed/);
  const lazy = buildReport({ periodDays: 7, plannedMinutes: 400, studiedMinutes: 100, tests: [], stepsCleared: 0, levelFrom: 5, levelNow: 5,
    targetLevel: 8, gains: [], weakest: null, daysSinceStudy: 4, stepsBehind: 3 });
  assert.equal(lazy.rag, 'red');
  assert.equal(lazy.concern, 'No study logged for 4 days.');
});

test('parent message guard: only numbers from the template, Indian digits included', async () => {
  const { sameNumbersOnly, toAsciiDigits, parentRewritePrompt } = await import('../src/index.js');
  const src = 'Effort: studied 5 h 40 min of 6 h 40 min planned (85%). Progress: level 5.3 → 5.8 of the 8 needed. (7 Dec 2026)';
  assert.equal(sameNumbersOnly('Asha studied 5 h 40 min, 85% of the plan, and is at level 5.8 of 8.', src), true);
  assert.equal(sameNumbersOnly('Asha studied 340 minutes.', src), false);
  assert.equal(toAsciiDigits('८५%'), '85%');
  assert.equal(sameNumbersOnly('आशा ने योजना का ८५% पढ़ा।', src), true);
  assert.equal(sameNumbersOnly('आशा ने योजना का ९०% पढ़ा।', src), false);
  assert.match(parentRewritePrompt(src, 'Hindi').system, /Write in Hindi/);
});

test('diagnostic stops at 30 questions and covers every sub-topic at least twice', () => {
  for (const examId of pack.exams.map(e => e.id)) {
    const exam = examOf(pack, examId);
    const subs = subsForExam(pack, examId);
    for (const pattern of [() => true, () => false, () => Math.random() < 0.5]) {
      const responses: Response[] = [];
      for (let i = 0; i < 100; i++) {
        const it = nextDiagnosticItem(bank, subs, responses, 5, exam.targetLevel);
        if (!it) break;
        responses.push({ itemId: it.id, subTopicId: it.subTopicId, a: it.a, b: it.b, c: it.c, correct: pattern(), confidence: 'sure', seconds: 60, source: 'diagnostic' });
      }
      assert.ok(responses.length <= DEFAULT_CAT.maxTotal, `${examId}: ${responses.length} questions`);
      assert.ok(expectedDiagnosticLength(subs.length) <= DEFAULT_CAT.maxTotal);
      for (const s of subs) {
        const n = responses.filter(r => r.subTopicId === s.id).length;
        const avail = bank.filter(i => i.subTopicId === s.id && i.status === 'approved').length;
        assert.ok(n >= Math.min(2, avail), `${examId}/${s.id}: only ${n} questions`);
      }
    }
  }
});

test('diagnostic never repeats a question or, while others are left, a question template', async () => {
  const { stemFamily } = await import('../src/index.js');
  assert.equal(stemFamily('n(A) = 12, n(B) = 9 and n(A ∩ B) = 4. Find n(A ∪ B).'), stemFamily('n(A) = 20, n(B) = −3 and n(A ∩ B) = 7. Find n(A ∪ B).'));
  assert.equal(stemFamily('How many elements are in the set {1, 2, 3}?'), stemFamily('How many elements are in the set {a, b}?'));
  assert.notEqual(stemFamily('Find f(2).'), stemFamily('Find the range of f.'));
  for (const examId of pack.exams.map(e => e.id)) {
    const exam = examOf(pack, examId);
    const subs = subsForExam(pack, examId);
    for (let run = 0; run < 5; run++) {
      const responses: Response[] = [];
      const asked: Item[] = [];
      for (let i = 0; i < 100; i++) {
        const it = nextDiagnosticItem(bank, subs, responses, 5, exam.targetLevel);
        if (!it) break;
        asked.push(it);
        responses.push({ itemId: it.id, subTopicId: it.subTopicId, a: it.a, b: it.b, c: it.c, correct: Math.random() < 0.5, confidence: 'sure', seconds: 60, source: 'diagnostic' });
      }
      assert.ok(asked.length <= 30);
      assert.equal(new Set(asked.map(i => i.id)).size, asked.length, `${examId}: same question twice`);
      for (const s of subs) {
        const mine = asked.filter(i => i.subTopicId === s.id);
        const cap = Math.min(DEFAULT_CAT.maxLevel, exam.targetLevel + 1, s.maxLevel ?? Infinity);
        const families = new Set(bank.filter(i => i.subTopicId === s.id && i.status === 'approved' && i.b >= s.minLevel && i.b <= cap).map(i => stemFamily(i.stem))).size;
        if (families >= mine.length)
          assert.equal(new Set(mine.map(i => stemFamily(i.stem))).size, mine.length, `${examId}/${s.id}: same template twice`);
      }
    }
  }
});

test('SWOT: a student two levels short of JEE Main gets weaknesses and threats, one at target gets strengths', () => {
  const subs = subsForExam(pack, 'jm'), exam = examOf(pack, 'jm');
  const at = (theta: number) => Object.fromEntries(subs.map(s => [s.id, { theta: Math.min(theta, s.maxLevel ?? theta), sd: 0.5, n: 3 }]));
  const short = swot(subs, at(exam.targetLevel - 2), exam);
  assert.ok(short.some(r => r.quadrant === 'T') && short.some(r => r.quadrant === 'W'), JSON.stringify(short.map(r => [r.subTopicId, r.mastery, r.quadrant])));
  assert.ok(swot(subs, at(exam.targetLevel), exam).every(r => r.quadrant === 'S'));
  const close = swot(subs, at(exam.targetLevel - 0.75), exam);
  assert.ok(close.every(r => r.quadrant === 'S' || r.quadrant === 'O'));
});
