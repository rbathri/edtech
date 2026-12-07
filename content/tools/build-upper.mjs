// Builds the Class 9-10 to JEE Advanced question bank (levels 4 to 9) for the Sets ladder.
// Ported from the prototype's question templates, now stored as fixed items with IRT tags.
// Usage: node content/tools/build-upper.mjs   (from code/). check-bank.mjs re-solves every item by brute force.
import { writeFileSync } from 'node:fs';
import { rng, int, pick, shuffle, options } from './lib.mjs';

const r = rng(20261208);
const items = [], stems = new Set();
let n = 0;
const F = x => (x < 0 ? '−' + -x : String(x));
const sx = x => (x ? (x < 0 ? ' − ' + -x : ' + ' + x) : '');
const tm = (a, v) => (a === 1 ? v : a === -1 ? '−' + v : F(a) + v);
const nz = (a, b) => { let x; do x = int(r, a, b); while (!x); return x; };
const fact = k => (k <= 1 ? 1 : k * fact(k - 1));
const C = (a, b) => fact(a) / (fact(b) * fact(a - b));
const sample = (hi, k) => shuffle(r, Array.from({ length: hi }, (_, i) => i + 1)).slice(0, k).sort((x, y) => x - y);
const set = xs => '{' + xs.join(', ') + '}';
const jit = b => +(b + (r() - 0.5) * 0.4).toFixed(2);

function add(sub, b, stem, ans, distractors, solution, check, tags = []) {
  if (stems.has(stem)) return; stems.add(stem);
  const opts = options(F(ans), distractors.map(F), [ans + 1, ans - 1, ans + 2, ans * 2].map(F));
  const order = shuffle(r, [0, 1, 2, 3]);
  items.push({ id: `srf-${sub}-u${String(++n).padStart(3, '0')}`, subTopicId: sub, a: 1.7, b: jit(b), c: 0.25,
    stem, options: order.map(i => opts[i]), answerIndex: order.indexOf(0), solution, status: 'approved', source: 'claude_generated', tags, check });
}
const times = (k, f) => { for (let i = 0; i < k; i++) f(i); };

// ---------- numsets, Class 9-10 (level 4) ----------
times(18, i => {
  const a = int(r, -9, 3), b = a + int(r, 3, 12), lo = i % 2 ? '[' : '(', hi = i % 4 < 2 ? ']' : ')';
  const ans = (hi === ']' ? b : b - 1) - (lo === '[' ? a : a + 1) + 1;
  add('numsets', 4.0, `How many integers are in the interval ${lo}${F(a)}, ${F(b)}${hi}?`, ans, [b - a + 1, b - a - 1, b - a],
    `A square bracket includes the end point and a round bracket leaves it out. Count from ${F(lo === '[' ? a : a + 1)} to ${F(hi === ']' ? b : b - 1)}: ${ans} integers.`,
    { kind: 'intervalCount', a, b, lo, hi }, ['intervals']);
});

// ---------- venn: two and three sets (levels 4 to 8) ----------
times(10, () => {
  const c = int(r, 3, 15), a = c + int(r, 5, 30), b = c + int(r, 5, 30);
  add('venn', 4.0, `n(A) = ${a}, n(B) = ${b} and n(A ∩ B) = ${c}. Find n(A ∪ B).`, a + b - c, [a + b, a + b + c, a - c],
    `n(A ∪ B) = n(A) + n(B) − n(A ∩ B) = ${a} + ${b} − ${c} = ${a + b - c}.`, { kind: 'atLeastOne', a, b, c, N: a + b }, ['formula']);
});
times(10, () => {
  const c = int(r, 5, 20), a = c + int(r, 10, 40), b = c + int(r, 10, 40), u = a + b - c + int(r, 5, 40);
  add('venn', 5.5, `n(U) = ${u}, n(A) = ${a}, n(B) = ${b}, n(A ∩ B) = ${c}. Find n(A′ ∩ B′).`, u - (a + b - c), [u - a - b, u - c, a + b - c],
    `By De Morgan’s law, A′ ∩ B′ = (A ∪ B)′, so n = ${u} − (${a} + ${b} − ${c}) = ${u - (a + b - c)}.`, { kind: 'neither', N: u, a, b, c }, ['de-morgan']);
});
times(12, i => {
  const reg = Array.from({ length: 7 }, () => int(r, 2, 12)), [o1, o2, o3, ab, bc, ca, abc] = reg;
  const A = o1 + ab + ca + abc, B = o2 + ab + bc + abc, Cc = o3 + bc + ca + abc, AB = ab + abc, BC = bc + abc, CA = ca + abc, U = reg.reduce((x, y) => x + y, 0);
  const check = { kind: i % 2 ? 'threeExactlyOne' : 'threeUnion', A, B, C: Cc, AB, BC, CA, ABC: abc };
  if (i % 2 === 0) add('venn', 7.0, `n(A) = ${A}, n(B) = ${B}, n(C) = ${Cc}, n(A ∩ B) = ${AB}, n(B ∩ C) = ${BC}, n(C ∩ A) = ${CA} and n(A ∩ B ∩ C) = ${abc}. Find n(A ∪ B ∪ C).`,
    U, [A + B + Cc - AB - BC - CA, A + B + Cc, U + abc], `n(A ∪ B ∪ C) = ${A} + ${B} + ${Cc} − ${AB} − ${BC} − ${CA} + ${abc} = ${U}.`, check, ['three-sets']);
  else add('venn', 8.0, `In a survey, ${A} read paper A, ${B} read paper B, ${Cc} read paper C, ${AB} read A and B, ${BC} read B and C, ${CA} read C and A, and ${abc} read all three. How many read exactly one paper?`,
    o1 + o2 + o3, [U, U - abc, A + B + Cc - 2 * (AB + BC + CA)], `Only A = ${A} − ${AB} − ${CA} + ${abc} = ${o1}, only B = ${o2}, only C = ${o3}. Exactly one = ${o1 + o2 + o3}.`, check, ['three-sets']);
});

// ---------- power set and Cartesian product (levels 5 to 8) ----------
times(16, i => {
  const k = int(r, 3, 8);
  if (i % 2) add('power', 5.0, `A has ${k} elements. How many elements does its power set P(A) have?`, 2 ** k, [2 * k, k * k, 2 ** k - 1], `Each element is in or out of a subset: 2^${k} = ${2 ** k}.`, { kind: 'subsets', m: k }, ['power-set']);
  else add('power', 5.5, `A has ${k} elements. How many proper, non-empty subsets does A have?`, 2 ** k - 2, [2 ** k, 2 ** k - 1, 2 * k], `All subsets 2^${k} = ${2 ** k}, minus ∅ and A itself: ${2 ** k - 2}.`, { kind: 'properNonEmpty', m: k }, ['power-set']);
});
times(16, i => {
  if (i % 2) { const m = int(r, 2, 4), k = int(r, 2, 3); add('power', 6.5, `n(A) = ${m} and n(B) = ${k}. How many subsets does A × B have?`, 2 ** (m * k), [m * k, 2 ** (m + k), (m * k) ** 2], `n(A × B) = ${m} × ${k} = ${m * k}, so it has 2^${m * k} = ${2 ** (m * k)} subsets.`, { kind: 'relationsAB', m, n: k }, ['cartesian']); }
  else { const c = int(r, 2, 6), m = c + int(r, 1, 5), k = c + int(r, 1, 5); add('power', 7.0, `n(A) = ${m}, n(B) = ${k} and n(A ∩ B) = ${c}. Find n[(A × B) ∩ (B × A)].`, c * c, [m * k, 2 * c, c], `(A × B) ∩ (B × A) = (A ∩ B) × (A ∩ B), which has ${c} × ${c} = ${c * c} elements.`, { kind: 'crossCommon', m, n: k, c }, ['cartesian']); }
});
times(10, i => {
  const k = int(r, 5, 9);
  if (i % 2) { const t = int(r, 1, 3); add('power', 8.0, `How many subsets of {1, 2, …, ${k}} contain none of the numbers ${Array.from({ length: t }, (_, j) => j + 1).join(', ')}?`, 2 ** (k - t), [2 ** k - 2 ** t, 2 ** (k - t) - 1, 2 ** k - t], `Those ${t} numbers are left out and the other ${k - t} are free: 2^${k - t} = ${2 ** (k - t)}.`, { kind: 'avoidFirst', m: k, t }, ['counting']); }
  else add('power', 8.0, `How many subsets of a set with ${k} elements have at least 2 elements?`, 2 ** k - k - 1, [2 ** k - k, 2 ** k - 2, 2 ** k - 1], `All subsets 2^${k} = ${2 ** k}, minus ∅ and the ${k} single-element sets: ${2 ** k - k - 1}.`, { kind: 'atLeastTwo', m: k }, ['counting']);
});

// ---------- relations (levels 5 to 8) ----------
times(18, i => {
  if (i % 2) { const m = int(r, 2, 3), k = int(r, 2, 3); add('rel', 5.0, `n(A) = ${m} and n(B) = ${k}. How many relations are there from A to B?`, 2 ** (m * k), [m * k, 2 ** (m + k), (m * k) ** 2], `A relation is a subset of A × B, which has ${m * k} pairs: 2^${m * k} = ${2 ** (m * k)} relations.`, { kind: 'relationsAB', m, n: k }, ['counting-relations']); }
  else { const A = sample(9, int(r, 4, 6)), k = int(r, 1, 3), dom = A.filter(x => A.includes(x + k)); add('rel', 5.3, `A = ${set(A)} and R = {(a, b) : a, b ∈ A, b = a + ${k}}. How many elements does R have?`, dom.length, [A.length, A.length - k, dom.length + 1], `The pairs are ${dom.length ? dom.map(x => `(${x}, ${x + k})`).join(', ') : 'none'}: ${dom.length} in all.`, { kind: 'shiftPairs', A, k }, ['rule']); }
});
times(10, i => {
  const m = int(r, 6, 12);
  if (i % 2) { let c = 0; for (let a = 1; a <= m; a++) c += Math.floor(m / a); add('rel', 6.5, `On A = {1, 2, …, ${m}}, R = {(a, b) : a divides b}. How many ordered pairs are in R?`, c, [m, (m * (m + 1)) / 2, c - m], `For each a, count the multiples of a up to ${m}: ${Array.from({ length: m }, (_, j) => Math.floor(m / (j + 1))).join(' + ')} = ${c}.`, { kind: 'dividesPairs', m }, ['rule']); }
  else { const s = int(r, m, m + 4); let p = 0; for (let a = 1; a <= m; a++) if (s - a >= 1 && s - a <= m) p++; add('rel', 6.5, `On A = {1, 2, …, ${m}}, R = {(a, b) : a + b = ${s}}. How many ordered pairs are in R?`, p, [m, s - 1, Math.floor(p / 2)], `a can be any value with 1 ≤ ${s} − a ≤ ${m}, that is ${s - m} ≤ a ≤ ${Math.min(m, s - 1)}: ${p} pairs.`, { kind: 'sumPairs', m, s }, ['rule']); }
});
times(16, i => {
  if (i % 2) { const m = int(r, 2, 3), k = int(r, 2, 4), t = int(r, 2, 3), A = C(m * k, t); add('rel', 8.0, `n(A) = ${m} and n(B) = ${k}. How many relations from A to B contain exactly ${t} ordered pairs?`, A, [2 ** (m * k), (m * k) ** t, C(m * k, t - 1)], `A × B has ${m * k} pairs; choose any ${t} of them: ${m * k}C${t} = ${A}.`, { kind: 'relationsExactly', m, n: k, t }, ['counting-relations']); }
  else { const k = int(r, 2, 4); add('rel', 7.0, `How many relations are there on a set with ${k} elements?`, 2 ** (k * k), [2 ** k, k * k, 2 ** (2 * k)], `A × A has ${k}² = ${k * k} pairs and any subset is a relation: 2^${k * k} = ${2 ** (k * k)}.`, { kind: 'relationsOn', m: k }, ['counting-relations']); }
});

// ---------- types of relations (levels 6 to 9) ----------
for (const k of [2, 3, 4]) add('types', 6.3, `How many reflexive relations are there on a set with ${k} elements?`, 2 ** (k * k - k), [2 ** (k * k), 2 ** ((k * (k + 1)) / 2), 2 ** k], `The ${k} pairs (a, a) must be in; the other ${k * k - k} pairs are free: 2^${k * k - k} = ${2 ** (k * k - k)}.`, { kind: 'reflexive', m: k }, ['reflexive']);
for (const k of [2, 3, 4]) add('types', 7.0, `How many symmetric relations are there on a set with ${k} elements?`, 2 ** ((k * (k + 1)) / 2), [2 ** (k * k), 2 ** (k * k - k), 2 ** ((k * (k - 1)) / 2)], `Choose each of the ${k} diagonal pairs and each of the ${(k * (k - 1)) / 2} unordered pairs {a, b}: 2^${(k * (k + 1)) / 2} = ${2 ** ((k * (k + 1)) / 2)}.`, { kind: 'symmetric', m: k }, ['symmetric']);
for (const k of [2, 3, 4]) add('types', 7.5, `How many relations on a set with ${k} elements are both reflexive and symmetric?`, 2 ** ((k * (k - 1)) / 2), [2 ** ((k * (k + 1)) / 2), 2 ** (k * k - k), 2 ** k], `Diagonal pairs are forced; each of the ${(k * (k - 1)) / 2} unordered pairs {a, b} is in or out: 2^${(k * (k - 1)) / 2} = ${2 ** ((k * (k - 1)) / 2)}.`, { kind: 'reflSym', m: k }, ['reflexive', 'symmetric']);
for (const k of [3, 4, 5]) { const B = { 3: 5, 4: 15, 5: 52 }[k]; add('types', 8.3, `How many equivalence relations are there on a set with ${k} elements?`, B, [2 ** k, fact(k), B + 1], `Each equivalence relation is a partition of the set into classes. A set of ${k} elements has ${B} partitions.`, { kind: 'equivalences', m: k }, ['equivalence']); }
times(24, () => {
  const k = int(r, 4, 6), t = int(r, 2, 3), pairs = [];
  while (pairs.length < t) { const a = int(r, 1, k), b = int(r, 1, k); if (a !== b && !pairs.some(p => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))) pairs.push([a, b]); }
  const par = Array.from({ length: k + 1 }, (_, i) => i), f = x => (par[x] === x ? x : (par[x] = f(par[x])));
  pairs.forEach(([a, b]) => (par[f(a)] = f(b)));
  const sz = {}; for (let i = 1; i <= k; i++) sz[f(i)] = (sz[f(i)] || 0) + 1;
  const ans = Object.values(sz).reduce((x, y) => x + y * y, 0);
  add('types', 8.8, `A = {1, 2, …, ${k}}. How many ordered pairs are in the smallest equivalence relation on A containing ${pairs.map(p => `(${p[0]}, ${p[1]})`).join(' and ')}?`, ans, [k + 2 * t, k + t, ans + 2],
    `Those pairs join elements into classes of sizes ${Object.values(sz).sort((a, b) => b - a).join(', ')}. Each class of size s gives s² pairs: total ${ans}.`, { kind: 'eqClosure', m: k, pairs }, ['equivalence']);
});

// ---------- functions (levels 5 to 9) ----------
times(14, () => {
  const a = nz(-5, 6), b = int(r, -9, 9), k = int(r, 3, 9), u = a + b, v = 2 * a + b;
  add('fun', 5.2, `f(x) = ax + b, with f(1) = ${F(u)} and f(2) = ${F(v)}. Find f(${k}).`, a * k + b, [a * k, u * k, a * k - b],
    `a = f(2) − f(1) = ${F(a)} and b = f(1) − a = ${F(b)}, so f(${k}) = ${F(a)}(${k})${sx(b)} = ${F(a * k + b)}.`, { kind: 'linearValue', u, v, k }, ['values']);
});
times(14, i => {
  if (i % 2) { const c = int(r, 5, 50), q = Math.floor(Math.sqrt(c)); add('fun', 6.5, `How many integers are in the domain of f(x) = √(${c} − x²)?`, 2 * q + 1, [2 * q, q + 1, c], `Need x² ≤ ${c}, so −${q} ≤ x ≤ ${q} for integers: ${2 * q + 1} values.`, { kind: 'domainCircle', c }, ['domain']); }
  else { const p = int(r, -5, 3), q = p + int(r, 3, 9); add('fun', 7.0, `How many integers are in the domain of f(x) = √((x${sx(-p)})(${q} − x))?`, q - p + 1, [q - p, q - p - 1, q + p], `The product is non-negative when ${F(p)} ≤ x ≤ ${q}: ${q - p + 1} integers.`, { kind: 'domainProduct', p, q }, ['domain']); }
});
times(14, () => {
  let a, b; do { a = nz(-4, 5); b = int(r, -9, 9); } while ((2 * a + b) % 3 !== 0);
  const c = (2 * a + b) / 3, k = int(r, -3, 5);
  add('fun', 8.5, `f(x) + 2f(1 − x) = ${tm(a, 'x')}${sx(b)} for all real x. Find f(${F(k)}).`, c - a * k, [a * k + b, c + a * k, -a * k],
    `Put 1 − x for x: f(1 − x) + 2f(x) = ${F(a)}(1 − x)${sx(b)}. Eliminating f(1 − x) gives 3f(x) = ${F(2 * a + b)} − ${3 * a}x, so f(x) = ${F(c)} − (${F(a)})x and f(${F(k)}) = ${F(c - a * k)}.`, { kind: 'funcEq', a, b, k }, ['functional-equation']);
});

// ---------- one-one and onto (levels 6 to 9) ----------
times(20, () => { const m = int(r, 2, 5), k = int(r, 2, 4); add('onto', 6.2, `How many functions are there from a set with ${m} elements to a set with ${k} elements?`, k ** m, [m ** k, m * k, 2 ** (m * k)], `Each of the ${m} inputs chooses one of ${k} outputs: ${k}^${m} = ${k ** m}.`, { kind: 'functions', m, n: k }, ['counting-functions']); });
times(20, () => { const m = int(r, 2, 4), k = m + int(r, 0, 3), A = fact(k) / fact(k - m); add('onto', 7.0, `How many one-one functions are there from a set with ${m} elements to a set with ${k} elements?`, A, [C(k, m), k ** m, fact(m)], `The first input has ${k} choices, the next ${k - 1}, and so on: ${k}P${m} = ${A}.`, { kind: 'injections', m, n: k }, ['one-one']); });
times(12, i => {
  const m = int(r, 3, 6);
  if (i % 2) add('onto', 7.8, `How many onto functions are there from a set with ${m} elements to a set with 2 elements?`, 2 ** m - 2, [2 ** m, 2 ** m - 1, 2 * m], `All functions 2^${m} = ${2 ** m}, minus the 2 constant functions: ${2 ** m - 2}.`, { kind: 'surjections', m, n: 2 }, ['onto']);
  else { const A = 3 ** m - 3 * 2 ** m + 3; add('onto', 8.6, `How many onto functions are there from a set with ${m} elements to a set with 3 elements?`, A, [3 ** m, 3 ** m - 3 * 2 ** m, fact(m)], `Inclusion and exclusion: 3^${m} − 3·2^${m} + 3 = ${3 ** m} − ${3 * 2 ** m} + 3 = ${A}.`, { kind: 'surjections', m, n: 3 }, ['onto']); }
});

// ---------- composition and inverse (levels 6 to 9) ----------
times(14, () => {
  const a = nz(-4, 5), b = int(r, -6, 6), c = nz(-4, 5), e = int(r, -6, 6), k = int(r, -3, 4);
  add('comp', 6.2, `f(x) = ${tm(a, 'x')}${sx(b)} and g(x) = ${tm(c, 'x')}${sx(e)}. Find (f ∘ g)(${F(k)}).`, a * (c * k + e) + b, [c * (a * k + b) + e, a * k + b + (c * k + e), (a * k + b) * (c * k + e)],
    `g(${F(k)}) = ${F(c * k + e)}, then f(${F(c * k + e)}) = ${F(a * (c * k + e) + b)}. Note: g first, then f.`, { kind: 'composeLinear', a, b, c, e, k }, ['composition']);
});
times(14, i => {
  if (i % 2) { const a = nz(-5, 6), b = int(r, -9, 9), y = int(r, -5, 8), k = a * y + b; add('comp', 7.0, `f(x) = ${tm(a, 'x')}${sx(b)}. Find f⁻¹(${F(k)}).`, y, [a * k + b, -y, y + 1], `Solve ${tm(a, 'y')}${sx(b)} = ${F(k)}: y = (${F(k)}${sx(-b)}) ÷ ${F(a)} = ${F(y)}.`, { kind: 'inverseLinear', a, b, k }, ['inverse']); }
  else { const p = int(r, -5, 5), q = nz(-4, 4), k = int(r, -3, 4), fg = (k + q) ** 2 + p, gf = k * k + p + q; add('comp', 7.5, `f(x) = x²${sx(p)} and g(x) = x${sx(q)}. Find f(g(${F(k)})) − g(f(${F(k)})).`, fg - gf, [gf - fg, fg + gf, fg], `f(g(${F(k)})) = (${F(k + q)})²${sx(p)} = ${F(fg)} and g(f(${F(k)})) = ${F(k * k + p)}${sx(q)} = ${F(gf)}; difference ${F(fg - gf)}.`, { kind: 'composeSquare', p, q, k }, ['composition']); }
});
times(14, () => {
  const a = int(r, 2, 3) * pick(r, [1, -1]), b = nz(-3, 4), k = int(r, -2, 3), A = a ** 3 * k + b * (a * a + a + 1);
  add('comp', 8.6, `f(x) = ${tm(a, 'x')}${sx(b)}. Find f(f(f(${F(k)}))).`, A, [a ** 3 * k + b, 3 * (a * k + b), a ** 3 * k + 3 * b],
    `f(f(f(x))) = a³x + b(a² + a + 1) = ${F(a ** 3)}(${F(k)}) + ${F(b)}(${a * a + a + 1}) = ${F(A)}.`, { kind: 'tripleCompose', a, b, k }, ['composition']);
});

writeFileSync(new URL('../packs/maths-srf/questions.upper.json', import.meta.url), JSON.stringify(items, null, 1) + '\n');
const by = {}; items.forEach(i => (by[i.subTopicId] = (by[i.subTopicId] || 0) + 1));
console.log(`wrote ${items.length} items`, by);
