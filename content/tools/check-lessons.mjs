// Checks every lesson and formula sheet: structure, coverage of every step, diagrams, and worked-example answers
// re-computed by code. Usage: node content/tools/check-lessons.mjs [packDir]   (exit code 1 on any failure)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadLessons, loadFormulas, checkLessons } from './lessons.mjs';

const dir = process.argv[2] ?? new URL('../packs/maths-srf/', import.meta.url).pathname;
const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
const lessons = loadLessons(dir), formulas = loadFormulas(dir);
const errors = checkLessons(pack, lessons, formulas);
const ex = lessons.flatMap(l => l.examples ?? []), checked = ex.filter(x => x.check).length;
const dg = lessons.flatMap(l => [...(l.sections ?? []), ...(l.examples ?? [])]).filter(x => x.diagram).length;
console.log(`${lessons.length} lessons: ${ex.length} worked examples (${checked} answers re-computed by code), ${dg} diagrams. ${formulas.length} formula sheets.`);
if (errors.length) { console.error(errors.join('\n')); console.error(`${errors.length} problems`); process.exit(1); }
console.log('All lesson checks passed.');
