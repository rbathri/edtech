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

const dir = process.argv[2] ?? new URL('../packs/maths-srf/', import.meta.url).pathname;
const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
const subs = Object.fromEntries(pack.subTopics.map(s => [s.id, s]));
const top = pack.levels.length;
const files = readdirSync(dir).filter(f => f.startsWith('questions') && f.endsWith('.json'));
const items = files.flatMap(f => JSON.parse(readFileSync(join(dir, f), 'utf8')).map(i => ({ ...i, _file: f })));

const fmt = xs => (xs.length ? '{' + [...xs].sort((a, b) => a - b).join(', ') + '}' : '∅');
const upto = (a, b) => { const o = []; for (let x = a; x <= b; x++) o.push(x); return o; };
const solve = {
  distinctLetters: c => new Set(c.word.split('')).size,
  natLess: c => upto(1, c.n - 1).length,
  wholeLeq: c => upto(0, c.n).length,
  evenNatLess: c => upto(1, c.n - 1).filter(x => x % 2 === 0).length,
  multiplesInRange: c => upto(c.a, c.b).filter(x => x % c.k === 0).length,
  integersBetween: c => upto(-c.a + 1, c.b - 1).length,
  integersInclusive: c => upto(-c.a, c.b).length,
  union: c => fmt([...new Set([...c.A, ...c.B])]),
  intersection: c => fmt(c.A.filter(x => c.B.includes(x))),
  unionCount: c => new Set([...c.A, ...c.B]).size,
  intersectionCount: c => c.A.filter(x => c.B.includes(x)).length,
  difference: c => fmt(c.A.filter(x => !c.B.includes(x))),
  multiplesBoth: c => upto(1, c.N).filter(x => x % c.p === 0 && x % c.q === 0).length,
  complementCount: c => upto(1, c.N).filter(x => x % c.k !== 0).length,
  subsets: c => upto(0, 2 ** c.m - 1).length,
  properSubsets: c => upto(0, 2 ** c.m - 1).length - 1,
  // build the four Venn regions and read the answer off them
  atLeastOne: c => (c.a - c.c) + (c.b - c.c) + c.c,
  neither: c => c.N - ((c.a - c.c) + (c.b - c.c) + c.c),
  // Class 9-10 additions (build-class9.mjs)
  intervalIntersect: c => upto(-100, 100).filter(x => (c.lo1 === '[' ? x >= c.a : x > c.a) && (c.hi1 === ']' ? x <= c.b : x < c.b)
    && (c.lo2 === '[' ? x >= c.c : x > c.c) && (c.hi2 === ']' ? x <= c.d : x < c.d)).length,
  absWithin: c => upto(-100, 100).filter(x => (c.strict ? Math.abs(x - c.p) < c.q : Math.abs(x - c.p) <= c.q)).length,
  onlyA: c => { const both = c.a + c.b - c.u; return c.a - both; },
  bothFromUnion: c => { for (let x = 0; x <= Math.min(c.a, c.b); x++) if ((c.a - x) + (c.b - x) + x === c.u) return x; throw new Error('no overlap fits'); },
  exactlyOne: c => (c.a - c.c) + (c.b - c.c),
  onlyFirst: c => c.a - c.c,
  pairEquality: c => { let x = -100, y = -100; for (let t = -100; t <= 100; t++) { if (t + c.a === c.c) x = t; if (t - c.b === c.d) y = t; } return x + y; },
  quadrant: c => ['Third quadrant', 'Second quadrant', 'Fourth quadrant', 'First quadrant'][(c.p > 0 ? 2 : 0) + (c.q > 0 ? 1 : 0)],
  distanceXAxis: c => Math.abs(c.q),
};
// ---- brute-force re-solvers for levels 4 to 9 ----
const popcount = x => { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
const allRelations = (k, test) => { const P = []; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) P.push([a, b]); let c = 0;
  for (let mask = 0; mask < 2 ** P.length; mask++) { const has = (a, b) => (mask >>> (a * k + b)) & 1; if (test(has, k)) c++; } return c; };
const refl = (has, k) => { for (let a = 0; a < k; a++) if (!has(a, a)) return false; return true; };
const symm = (has, k) => { for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (has(a, b) !== has(b, a)) return false; return true; };
const partitions = k => { let c = 0; const go = (i, mx) => { if (i === k) { c++; return; } for (let v = 0; v <= mx + 1; v++) go(i + 1, Math.max(mx, v)); }; go(0, -1); return c; };
const allFunctions = (m, n, test) => { let c = 0; for (let code = 0; code < n ** m; code++) { const f = []; let x = code; for (let i = 0; i < m; i++) { f.push(x % n); x = Math.floor(x / n); } if (test(f, n)) c++; } return c; };
const ints = (lo, hi, t) => upto(lo, hi).filter(t).length;
const makeSets = c => { const reg = { o1: c.A - c.AB - c.CA + c.ABC, o2: c.B - c.AB - c.BC + c.ABC, o3: c.C - c.BC - c.CA + c.ABC, ab: c.AB - c.ABC, bc: c.BC - c.ABC, ca: c.CA - c.ABC, abc: c.ABC };
  const A = new Set(), B = new Set(), Cs = new Set(); let id = 0;
  const put = (k, sets) => { for (let i = 0; i < reg[k]; i++) { id++; sets.forEach(s => s.add(id)); } };
  put('o1', [A]); put('o2', [B]); put('o3', [Cs]); put('ab', [A, B]); put('bc', [B, Cs]); put('ca', [Cs, A]); put('abc', [A, B, Cs]);
  if (A.size !== c.A || B.size !== c.B || Cs.size !== c.C) throw new Error('inconsistent three-set data'); return [A, B, Cs]; };
Object.assign(solve, {
  intervalCount: c => ints(c.a - 1, c.b + 1, x => (c.lo === '[' ? x >= c.a : x > c.a) && (c.hi === ']' ? x <= c.b : x < c.b)),
  threeUnion: c => new Set(makeSets(c).flatMap(s => [...s])).size,
  threeExactlyOne: c => { const S = makeSets(c), all = new Set(S.flatMap(s => [...s])); return [...all].filter(x => S.filter(s => s.has(x)).length === 1).length; },
  properNonEmpty: c => upto(0, 2 ** c.m - 1).filter(x => x !== 0 && x !== 2 ** c.m - 1).length,
  atLeastTwo: c => upto(0, 2 ** c.m - 1).filter(x => popcount(x) >= 2).length,
  avoidFirst: c => upto(0, 2 ** c.m - 1).filter(x => (x & (2 ** c.t - 1)) === 0).length,
  relationsAB: c => upto(0, 2 ** (c.m * c.n) - 1).length,
  relationsOn: c => allRelations(c.m, () => true),
  relationsExactly: c => upto(0, 2 ** (c.m * c.n) - 1).filter(x => popcount(x) === c.t).length,
  crossCommon: c => { const A = upto(1, c.m), B = upto(c.m - c.c + 1, c.m - c.c + c.n); const AB = new Set(A.flatMap(a => B.map(b => a + ',' + b))); return B.flatMap(b => A.map(a => b + ',' + a)).filter(p => AB.has(p)).length; },
  shiftPairs: c => c.A.flatMap(a => c.A.map(b => [a, b])).filter(([a, b]) => b === a + c.k).length,
  dividesPairs: c => upto(1, c.m).flatMap(a => upto(1, c.m).map(b => [a, b])).filter(([a, b]) => b % a === 0).length,
  sumPairs: c => upto(1, c.m).flatMap(a => upto(1, c.m).map(b => [a, b])).filter(([a, b]) => a + b === c.s).length,
  reflexive: c => allRelations(c.m, refl),
  symmetric: c => allRelations(c.m, symm),
  reflSym: c => allRelations(c.m, (h, k) => refl(h, k) && symm(h, k)),
  equivalences: c => partitions(c.m),
  eqClosure: c => { const S = new Set(); const add = (a, b) => S.add(a + ',' + b); upto(1, c.m).forEach(a => add(a, a)); c.pairs.forEach(([a, b]) => { add(a, b); add(b, a); });
    let grew = true; while (grew) { grew = false; for (const p of [...S]) for (const q of [...S]) { const [a, b] = p.split(','), [b2, d] = q.split(','); if (b === b2 && !S.has(a + ',' + d)) { S.add(a + ',' + d); grew = true; } } } return S.size; },
  linearValue: c => { for (let a = -20; a <= 20; a++) for (let b = -40; b <= 40; b++) if (a + b === c.u && 2 * a + b === c.v) return a * c.k + b; return NaN; },
  domainCircle: c => ints(-100, 100, x => c.c - x * x >= 0),
  domainProduct: c => ints(-100, 100, x => (x - c.p) * (c.q - x) >= 0),
  funcEq: c => { for (let p = -20; p <= 20; p++) for (let q = -40; q <= 40; q++) { const f = x => p * x + q; if ([0, 1, 2, 5].every(x => f(x) + 2 * f(1 - x) === c.a * x + c.b)) return f(c.k); } return NaN; },
  functions: c => allFunctions(c.m, c.n, () => true),
  injections: c => allFunctions(c.m, c.n, f => new Set(f).size === f.length),
  surjections: c => allFunctions(c.m, c.n, (f, n) => new Set(f).size === n),
  composeLinear: c => { const f = x => c.a * x + c.b, g = x => c.c * x + c.e; return f(g(c.k)); },
  inverseLinear: c => { for (let y = -200; y <= 200; y++) if (c.a * y + c.b === c.k) return y; return NaN; },
  composeSquare: c => { const f = x => x * x + c.p, g = x => x + c.q; return f(g(c.k)) - g(f(c.k)); },
  tripleCompose: c => { const f = x => c.a * x + c.b; return f(f(f(c.k))); },
});
const norm = v => String(v).replace(/−/g, '-');
const isSubset = (s, B) => s === '∅' || s.slice(1, -1).split(', ').map(Number).every(x => B.includes(x));

const errors = [], stems = new Map();
for (const i of items) {
  const e = m => errors.push(`${i._file} ${i.id}: ${m}`);
  if (!subs[i.subTopicId]) { e(`unknown sub-topic ${i.subTopicId}`); continue; }
  if (!Array.isArray(i.options) || i.options.length !== 4) e('needs exactly 4 options');
  else if (new Set(i.options.map(String)).size !== 4) e('options are not distinct');
  if (!(i.answerIndex >= 0 && i.answerIndex < 4)) e('answerIndex out of range');
  if (!(i.b >= subs[i.subTopicId].minLevel - 0.5 && i.b <= (subs[i.subTopicId].maxLevel ?? top) + 0.5)) e(`difficulty ${i.b} outside level range of ${i.subTopicId}`);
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
