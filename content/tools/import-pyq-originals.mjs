// Turns original past JEE questions (content/jee/originals/**.jsonl) for one pack's chapters into a pack question file.
// Usage: node content/tools/import-pyq-originals.mjs [packDir]
// Only MCQs go into the bank (the app has no numerical-answer input yet). Difficulty is the pack's JEE Main tier.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const dir = process.argv[2] ?? join(root, 'content/packs/maths-srf');
const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
const chapters = { 'main/mathematics/sets-and-relations': 'rel', 'main/mathematics/functions': 'fun' };   // chapter -> default sub-topic

// Sub-topic from the wording; first match wins, else the chapter default.
const rules = [
  [/equivalence|reflexive|symmetric|transitive|partition/i, 'types'],
  [/one-one|one one|onto|injective|surjective|bijective|many-one/i, 'onto'],
  [/composition|\\circ|inverse|fog|gof|f\(f\(/i, 'comp'],
  [/domain|range|\\to|function/i, 'fun'],
  [/relation/i, 'rel'],
  [/power set|P\(A\)|cartesian|\\times/i, 'power'],
  [/survey|percent|%|venn|complement|n\(A\s*\\cup/i, 'venn'],
  [/\\cup|\\cap|subset|\\subset/i, 'setop'],
];
const subOf = (q, dflt) => (rules.find(([re]) => re.test(q.stem)) ?? [, dflt])[1];
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const when = q => { const [y, m, d] = q.date.split('-').map(Number); return `${q.exam} ${y}, ${d} ${months[m - 1]}${q.shift ? `, ${q.shift} shift` : ''}${q.paper ? `, Paper ${q.paper}` : ''}`; };
const srcName = { examside: 'examside.com', nta: 'NTA official paper', jeeadv: 'JEE Advanced official paper' };

const tier = (pack.tiers ?? []).find(t => t.id === 'main');
const out = [], skipped = { num: 0, bad: 0 };
for (const [path, dflt] of Object.entries(chapters)) {
  const f = join(root, 'content/jee/originals', `${path}.jsonl`);
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split('\n').filter(l => l.trim())) {
    const q = JSON.parse(line);
    if (q.type !== 'mcq') { skipped.num++; continue; }
    const ai = 'ABCD'.indexOf(q.answer);
    if (ai < 0 || q.options?.length !== 4) { skipped.bad++; continue; }
    const subTopicId = subOf(q, dflt);
    const maxLevel = pack.subTopics.find(s => s.id === subTopicId)?.maxLevel ?? pack.levels.length;
    out.push({
      id: `pyq-${q.id}`, subTopicId, a: 1.2, b: Math.min(tier?.maxB ? tier.maxB - 0.5 : 8, maxLevel), c: 0.25,
      stem: q.stem, options: q.options, answerIndex: ai,
      solution: `Official answer: (${q.answer}). Asked in ${when(q)}. Source: ${srcName[q.source] ?? q.source}.`,
      status: q.verified ? 'approved' : 'in_review', source: 'pyq', tier: 'main',
      tags: ['pyq', 'original', `asked:${when(q)}`, `src:${q.url}`],
    });
  }
}
writeFileSync(join(dir, 'questions.pyq-original.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`${out.length} original past questions written; skipped ${skipped.num} numerical, ${skipped.bad} malformed.`);
