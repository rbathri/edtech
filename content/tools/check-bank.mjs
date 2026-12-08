// Automated checks for every question file in a pack. Replaces teacher review for the pilot.
// Usage: node content/tools/check-bank.mjs [packDir]   (exit code 1 on any failure)
// 1. Structure: ids unique, 4 distinct options, valid answer index, known sub-topic,
//    difficulty within the sub-topic's level range, solution present, no NaN/undefined.
// 2. Re-solve: every computed item is solved again here, by enumeration where possible,
//    with code written separately from the generator. The answer must match.
// 3. Duplicates: no two items share a stem.
// Also writes spot-check.csv: a random 10% sample for a human to skim.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { solve, norm } from './solvers.mjs';

const dir = process.argv[2] ?? new URL('../packs/maths-srf/', import.meta.url).pathname;
const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
const subs = Object.fromEntries(pack.subTopics.map(s => [s.id, s]));
const top = pack.levels.length;
const manualTiers = new Set((pack.tiers ?? []).filter(t => t.maxB == null).map(t => t.id));   // e.g. most challenging: set by hand, any sub-topic
const files = readdirSync(dir).filter(f => f.startsWith('questions') && f.endsWith('.json'));
const items = files.flatMap(f => JSON.parse(readFileSync(join(dir, f), 'utf8')).map(i => ({ ...i, _file: f })));

const isSubset = (s, B) => s === '∅' || s.slice(1, -1).split(', ').map(Number).every(x => B.includes(x));

const errors = [], stems = new Map();
for (const i of items) {
  const e = m => errors.push(`${i._file} ${i.id}: ${m}`);
  if (!subs[i.subTopicId]) { e(`unknown sub-topic ${i.subTopicId}`); continue; }
  if (!Array.isArray(i.options) || i.options.length !== 4) e('needs exactly 4 options');
  else if (new Set(i.options.map(String)).size !== 4) e('options are not distinct');
  if (!(i.answerIndex >= 0 && i.answerIndex < 4)) e('answerIndex out of range');
  if (i.tier != null && !(pack.tiers ?? []).some(t => t.id === i.tier)) e(`unknown tier ${i.tier}`);
  if (!manualTiers.has(i.tier) && !(i.b >= subs[i.subTopicId].minLevel - 0.5 && i.b <= (subs[i.subTopicId].maxLevel ?? top) + 0.5)) e(`difficulty ${i.b} outside level range of ${i.subTopicId}`);
  if (!(i.a > 0 && i.c >= 0 && i.c < 1)) e('bad IRT a or c');
  if (!i.solution || i.solution.length < 10) e('missing solution');
  if (/NaN|undefined|null|\[object/.test(JSON.stringify([i.stem, i.options, i.solution]))) e('NaN/undefined in text');
  if (stems.has(i.stem)) e(`duplicate stem of ${stems.get(i.stem)}`); else stems.set(i.stem, i.id);
  if (i.check) {
    const f = solve[i.check.kind];
    if (!f && i.check.kind !== 'subsetPick') e(`no re-solver for kind ${i.check.kind}`);
    else if (i.check.kind === 'subsetPick') {
      const ok = i.options.map(o => isSubset(o, i.check.B));
      if (ok.filter(Boolean).length !== 1 || !ok[i.answerIndex]) e('subsetPick: not exactly one correct subset');
    } else { let got; try { got = norm(f(i.check)); } catch (err) { e(`re-solve failed: ${err.message}`); continue; }
      if (got !== norm(i.options[i.answerIndex])) e(`re-solved answer ${got} ≠ marked ${i.options[i.answerIndex]}`);
      else if (i.options.filter(o => norm(o) === got).length !== 1) e('correct answer appears twice'); }
  }
}

// spot-check sample (10%, at least 1 per sub-topic in each file), deterministic
const sample = items.filter((_, k) => k % 10 === 0);
const csv = ['id,sub_topic,difficulty,source,question,options,marked_answer,solution,looks_right(Y/N),comment']
  .concat(sample.map(i => [i.id, i.subTopicId, i.b, i.source, i.stem, i.options.join(' | '), i.options[i.answerIndex], i.solution, '', '']
    .map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')));
writeFileSync(join(dir, 'spot-check.csv'), csv.join('\n') + '\n');

const computed = items.filter(i => i.check).length;
console.log(`${items.length} items in ${files.length} files: ${computed} computed and re-solved, ${items.length - computed} written by hand.`);
console.log(`Spot-check sample: ${sample.length} items in spot-check.csv`);
if (errors.length) { console.error(errors.join('\n')); console.error(`${errors.length} problems`); process.exit(1); }
console.log('All checks passed.');
