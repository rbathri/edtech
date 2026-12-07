// Builds questions.tiers.json: questions that fill the five practice tiers for every sub-topic.
//   Board level and topic-wise level gaps, JEE Main and JEE Advanced gaps, and "Most challenging" problems.
// Tier comes from difficulty b (pack.json tiers: board < 6.5 ≤ topic < 7.5 ≤ main < 8.5 ≤ adv), except
// "challenge", which is set here by hand and kept out of step tests and mocks.
// Every answer is worked out here by formula and checked again by brute force in check-bank.mjs (solvers.mjs).
// Usage: node content/tools/build-tiers.mjs
import { writeFileSync } from 'node:fs';
import { rng, int, shuffle, options } from './lib.mjs';

const r = rng(20261207);
const items = [], stems = new Set();
let n = 0;
const F = x => (typeof x === 'number' && x < 0 ? '−' + -x : String(x));
const fact = k => (k <= 1 ? 1 : k * fact(k - 1));
const C = (a, b) => (b < 0 || b > a ? 0 : fact(a) / (fact(b) * fact(a - b)));
const jit = (lo, hi) => +(lo + r() * (hi - lo)).toFixed(2);
const set = xs => '{' + xs.join(', ') + '}';
const pairs = R => '{' + R.map(([a, b]) => `(${a}, ${b})`).join(', ') + '}';

/** b: [lo, hi] difficulty band; tier only for hand-set tiers. */
function add(sub, band, stem, ans, distractors, solution, check, tags = [], tier) {
  if (stems.has(stem)) return; stems.add(stem);
  const isNum = typeof ans === 'number';
  const opts = options(F(ans), distractors.map(F), isNum ? [ans + 1, ans - 1, ans + 2, ans * 2, ans + 3].map(F) : []);
  const order = shuffle(r, [0, 1, 2, 3]);
  items.push({ id: `srf-${sub}-t${String(++n).padStart(3, '0')}`, subTopicId: sub, a: tier === 'challenge' ? 1.4 : 1.7, b: jit(...band), c: 0.25,
    stem, options: order.map(i => opts[i]), answerIndex: order.indexOf(0), solution, status: 'approved', source: 'claude_generated',
    tags, check, ...(tier ? { tier } : {}) });
}
const BOARD = [5.6, 6.4], TOPIC = [6.6, 7.4], MAIN = [7.6, 8.4], ADV = [8.6, 9.4], TOP = [9.45, 9.5];

// ================= venn: topic-wise and JEE Main gaps, challenge =================
for (let i = 0; i < 6; i++) {
  const N = 100, a = int(r, 55, 80), b = int(r, 45, 70), x = Math.max(0, a + b - N);
  add('venn', TOPIC, `In a survey of 100 students, ${a}% like cricket and ${b}% like football. What is the least possible percentage who like both?`, x,
    [Math.min(a, b), a + b - 50, Math.abs(a - b)],
    `The union is at most 100%, so both ≥ ${a} + ${b} − 100 = ${x}. This is reached when everyone likes at least one game.`,
    { kind: 'minOverlapTwo', N, a, b }, ['least-overlap']);
}
for (let i = 0; i < 6; i++) {
  const reg = Array.from({ length: 7 }, () => int(r, 2, 9)), [o1, o2, o3, ab, bc, ca, abc] = reg;
  const A = o1 + ab + ca + abc, B = o2 + ab + bc + abc, Cc = o3 + bc + ca + abc, AB = ab + abc, BC = bc + abc, CA = ca + abc;
  const ans = ab + bc + ca;
  add('venn', MAIN, `n(A) = ${A}, n(B) = ${B}, n(C) = ${Cc}, n(A ∩ B) = ${AB}, n(B ∩ C) = ${BC}, n(C ∩ A) = ${CA} and n(A ∩ B ∩ C) = ${abc}. How many elements belong to exactly two of the sets?`,
    ans, [AB + BC + CA, AB + BC + CA - 2 * abc, ans + abc],
    `Exactly two = Σn(A ∩ B) − 3·n(A ∩ B ∩ C) = ${AB + BC + CA} − ${3 * abc} = ${ans}.`,
    { kind: 'threeExactlyTwo', A, B, C: Cc, AB, BC, CA, ABC: abc }, ['three-sets']);
}
for (const [a, b, c] of [[14, 15, 16], [16, 17, 15], [12, 15, 17], [18, 14, 16], [15, 15, 15], [17, 18, 13]]) {
  const N = 20, ans = Math.max(0, a + b + c - 2 * N) * 5;
  add('venn', TOP, `In a city, ${a * 5}% of people read newspaper A, ${b * 5}% read B and ${c * 5}% read C. What is the least possible percentage of people who read all three?`,
    ans, [Math.min(a, b, c) * 5, ans + 10, ans + 5],
    `Let x% read all three. Each person who does not read all three misses at least one paper, so the total of the misses, (100 − ${a * 5}) + (100 − ${b * 5}) + (100 − ${c * 5}) = ${300 - (a + b + c) * 5}%, is at least 100 − x. So x ≥ 100 − ${300 - (a + b + c) * 5} = ${ans}%, and this value can be reached when nobody misses two papers.`,
    { kind: 'minTriple', N, a, b, c, unit: 5 }, ['least-overlap', 'three-sets'], 'challenge');
}
for (const [a, b, c] of [[6, 5, 4], [7, 6, 5], [8, 5, 4]]) {
  const N = 12, ans = N - Math.max(a, b, c);
  add('venn', TOP, `In a group of ${N} people, ${a} play chess, ${b} play carrom and ${c} play cards. What is the largest possible number who play none of the three?`,
    ans, [N - a - b - c < 0 ? N - Math.min(a, b, c) : N - a - b - c, N - a, ans - 1],
    `To leave as many people as possible outside, squeeze every player into as few people as possible: let the smaller groups sit inside the largest one. Then only ${Math.max(a, b, c)} people play anything, and ${N} − ${Math.max(a, b, c)} = ${ans} play none.`,
    { kind: 'maxNone', N, a, b, c }, ['extremes', 'three-sets'], 'challenge');
}

// ================= power: JEE Advanced gaps and challenge =================
for (const [N, k] of [[4, 1], [4, 2], [5, 1], [3, 1], [5, 2], [3, 2]]) {
  const ans = C(N, k) * 3 ** (N - k);
  add('power', ADV, `S has ${N} elements. How many ordered pairs (X, Y) of subsets of S have exactly ${k} element${k > 1 ? 's' : ''} in common?`, ans,
    [C(N, k) * 2 ** (N - k), 3 ** N, C(N, k) * 4 ** (N - k)],
    `Choose the common element${k > 1 ? 's' : ''}: C(${N}, ${k}) = ${C(N, k)}. Every other element is in X only, in Y only, or in neither: 3^${N - k} = ${3 ** (N - k)}. Total ${ans}.`,
    { kind: 'pairsOverlapK', n: N, k }, ['pairs-of-subsets']);
}
for (const N of [6, 7, 8, 9]) {
  const ans = 2 ** (N - 1);
  add('power', ADV, `How many subsets of {1, 2, …, ${N}} have an odd number of elements?`, ans, [2 ** N, ans - 1, C(N, 1) + C(N, 3)],
    `Pair each subset with the one obtained by switching 1 in or out. This changes the size by one, so exactly half of the 2^${N} subsets are odd: ${ans}.`,
    { kind: 'oddSubsets', n: N }, ['parity']);
}
for (const N of [6, 7, 8, 9, 10]) {
  const fib = [1, 2]; for (let i = 2; i <= N; i++) fib.push(fib[i - 1] + fib[i - 2]);
  const ans = fib[N];
  add('power', TOP, `How many subsets of {1, 2, …, ${N}} (including ∅) contain no two consecutive numbers?`, ans, [fib[N - 1], 2 ** (N - 1), fib[N + 1] ?? ans + fib[N - 1]],
    `Let aₖ count such subsets of {1, …, k}. Either k is out (aₖ₋₁ ways) or k is in and k − 1 is out (aₖ₋₂ ways), so aₖ = aₖ₋₁ + aₖ₋₂ with a₁ = 2, a₂ = 3. This gives ${fib.slice(1, N + 1).join(', ')}, so the answer is ${ans}.`,
    { kind: 'noConsecutive', n: N }, ['recursion'], 'challenge');
}
for (const [N, k] of [[6, 3], [7, 3], [6, 4], [8, 4], [7, 5]]) {
  let cnt = 0; for (let m = 0; m < 2 ** N; m++) { let s = 0; for (let i = 0; i < N; i++) if ((m >> i) & 1) s += i + 1; if (s % k === 0) cnt++; }
  add('power', TOP, `How many subsets of {1, 2, …, ${N}} (including ∅) have a sum of elements divisible by ${k}?`, cnt, [Math.round(2 ** N / k) + 1, cnt + 3, cnt - 2],
    `Track the sum modulo ${k} as each number 1, …, ${N} is put in or left out (a small table of ${k} counts, updated ${N} times). The count for remainder 0 at the end is ${cnt}. (Close to 2^${N} ÷ ${k}, but not exactly.)`,
    { kind: 'sumDivisible', n: N, k }, ['modular'], 'challenge');
}
for (const [N, k] of [[4, 1], [5, 2], [4, 2]]) {
  const ans = C(N, k) * 2 ** (N - k);
  add('power', TOP, `S has ${N} elements. How many ordered pairs (X, Y) of subsets of S satisfy X ∪ Y = S and |X ∩ Y| = ${k}?`, ans,
    [C(N, k) * 3 ** (N - k), 2 ** N, C(N, k)],
    `Choose the ${k} shared element${k > 1 ? 's' : ''}: C(${N}, ${k}). Each other element must be in exactly one of X, Y (it cannot be in neither): 2^${N - k}. Total ${C(N, k)} × ${2 ** (N - k)} = ${ans}.`,
    { kind: 'pairsCoverOverlap', n: N, k }, ['pairs-of-subsets'], 'challenge');
}

// ================= rel: JEE Advanced gaps and challenge =================
for (const P of [[[1, 2], [2, 3], [3, 4]], [[1, 2], [2, 3], [3, 1]], [[1, 2], [3, 4], [2, 3]], [[1, 3], [3, 5], [5, 2]], [[2, 1], [1, 3]], [[1, 2], [2, 1], [2, 3]]]) {
  const S = new Set(P.map(p => p.join(','))); let grew = true;
  while (grew) { grew = false; for (const p of [...S]) for (const q of [...S]) { const [a, b] = p.split(','), [c, d] = q.split(','); if (b === c && !S.has(a + ',' + d)) { S.add(a + ',' + d); grew = true; } } }
  const ans = S.size;
  add('rel', ADV, `R = ${pairs(P)}. How many ordered pairs are in the smallest transitive relation that contains R?`, ans, [P.length, ans + 1, P.length * 2],
    `Keep adding (a, c) whenever (a, b) and (b, c) are present, until nothing new appears. The result is {${[...S].map(x => `(${x.replace(',', ', ')})`).join(', ')}}: ${ans} pairs.`,
    { kind: 'transClosure', pairs: P }, ['closure']);
}
for (const m of [2, 3]) {
  const ans = 2 ** m * 3 ** (m * (m - 1) / 2);
  add('rel', ADV, `How many antisymmetric relations are there on a set with ${m} elements?`, ans, [2 ** (m * m), 3 ** (m * (m - 1) / 2), 2 ** (m * (m + 1) / 2)],
    `Each of the ${m} diagonal pairs is free (2 ways). Each of the ${m * (m - 1) / 2} unordered pairs {a, b} can hold neither, (a, b) only or (b, a) only (3 ways). Total 2^${m} × 3^${m * (m - 1) / 2} = ${ans}.`,
    { kind: 'antisymmetric', m }, ['counting']);
}
for (const m of [2, 3, 4]) {
  add('rel', ADV, `How many relations on a set with ${m} elements are both symmetric and antisymmetric?`, 2 ** m, [1, 2 ** (m * (m + 1) / 2), m],
    `If (a, b) with a ≠ b were in R, symmetry would add (b, a) and break antisymmetry. So only diagonal pairs can appear, each in or out: 2^${m} = ${2 ** m}.`,
    { kind: 'symAntisym', m }, ['counting']);
}
add('rel', TOP, 'How many transitive relations are there on a set with 3 elements?', 171, [512, 64, 219],
  'There is no simple formula. Count by the shape of the relation (or check all 2⁹ = 512 relations by computer): 171 of them are transitive. For 2 elements the count is 13, which you can list by hand.',
  { kind: 'transitiveRel', m: 3 }, ['counting'], 'challenge');
add('rel', TOP, 'How many transitive relations are there on a set with 2 elements?', 13, [16, 8, 11],
  'All 16 relations on {a, b}: the only ones that fail transitivity contain (a, b) and (b, a) but miss (a, a) or (b, b). Those are 3 (missing one or both loops), so 16 − 3 = 13.',
  { kind: 'transitiveRel', m: 2 }, ['counting'], 'challenge');
add('rel', TOP, 'How many relations on {1, 2, 3} are both reflexive and transitive?', 29, [64, 27, 19],
  'Reflexive and transitive relations are “pre-orders”. Group the 3 elements into blocks (like an equivalence) and order the blocks partially. Counting all cases gives 29 (a computer check over the 64 reflexive relations agrees).',
  { kind: 'reflTrans', m: 3 }, ['counting'], 'challenge');
add('rel', TOP, 'How many relations on {1, 2, 3} are both symmetric and transitive (not necessarily reflexive)?', 15, [5, 8, 64],
  'Such a relation is an equivalence relation on some subset T of {1, 2, 3} (the elements related to anything). Sum over T of the number of partitions of T: 1 + 3·1 + 3·2 + 1·5 = 15.',
  { kind: 'symTrans', m: 3 }, ['counting'], 'challenge');
for (const m of [3, 4]) {
  add('rel', TOP, `How many relations on a set with ${m} elements are reflexive and antisymmetric?`, 3 ** (m * (m - 1) / 2), [2 ** (m * (m - 1) / 2), 2 ** (m * m - m), 3 ** m],
    `The ${m} diagonal pairs are forced in. Each of the ${m * (m - 1) / 2} unordered pairs {a, b} has 3 options: neither, (a, b) only, (b, a) only. Total 3^${m * (m - 1) / 2} = ${3 ** (m * (m - 1) / 2)}.`,
    { kind: 'reflAntisym', m }, ['counting'], 'challenge');
}

// ================= types: board gaps, challenge =================
const kinds = R => {
  const A = [1, 2, 3], has = (a, b) => R.some(([x, y]) => x === a && y === b);
  const Rf = A.every(a => has(a, a)), S = R.every(([a, b]) => has(b, a)), T = R.every(([a, b]) => R.filter(([c]) => c === b).every(([, d]) => has(a, d)));
  return Rf && S && T ? 'Equivalence relation' : Rf + S + T === 0 ? 'None of the three' : [Rf && 'reflexive', S && 'symmetric', T && 'transitive'].filter(Boolean).join(' and ').replace(/^./, x => x.toUpperCase()) + ' only';
};
const LABELS = ['Equivalence relation', 'Reflexive and symmetric only', 'Reflexive and transitive only', 'Symmetric and transitive only', 'Reflexive only', 'Symmetric only', 'Transitive only', 'None of the three'];
for (const R of [
  [[1, 1], [2, 2], [3, 3], [1, 2], [2, 1]], [[1, 1], [2, 2], [3, 3], [1, 2]], [[1, 1], [2, 2], [3, 3], [1, 2], [2, 1], [2, 3], [3, 2]],
  [[1, 2], [2, 1], [1, 1], [2, 2]], [[1, 2], [2, 3], [1, 3]], [[1, 2], [2, 1]], [[1, 1], [2, 2], [1, 2], [2, 3]], [[1, 1], [2, 2], [3, 3]],
  [[1, 2], [2, 3]], [[1, 1], [2, 2], [3, 3], [1, 2], [2, 3], [1, 3]],
]) {
  const ans = kinds(R), others = shuffle(r, LABELS.filter(x => x !== ans)).slice(0, 3);
  const has = (a, b) => R.some(([x, y]) => x === a && y === b);
  const why = [
    [1, 2, 3].every(a => has(a, a)) ? 'all of (1, 1), (2, 2), (3, 3) are present, so it is reflexive' : `(${[1, 2, 3].find(a => !has(a, a))}, ${[1, 2, 3].find(a => !has(a, a))}) is missing, so it is not reflexive`,
    R.every(([a, b]) => has(b, a)) ? 'every pair has its reverse, so it is symmetric' : `(${R.find(([a, b]) => !has(b, a)).join(', ')}) is present but its reverse is not, so it is not symmetric`,
  ];
  const bad = R.flatMap(([a, b]) => R.filter(([c]) => c === b).map(([, d]) => [a, b, d])).find(([a, , d]) => !has(a, d));
  why.push(bad ? `(${bad[0]}, ${bad[1]}) and (${bad[1]}, ${bad[2]}) are present but (${bad[0]}, ${bad[2]}) is not, so it is not transitive` : 'every two-step chain has its shortcut, so it is transitive');
  add('types', BOARD, `On A = {1, 2, 3}, R = ${pairs(R)}. Which describes R?`, ans, others, `Check each property: ${why.join('; ')}. So: ${ans}.`,
    { kind: 'relKind', A: [1, 2, 3], R }, ['properties']);
}
for (const [cls, m] of [[[3, 2], 5], [[2, 2, 1], 5], [[4, 1], 5], [[3, 3], 6], [[2, 2, 2], 6]]) {
  const P = []; let start = 1; for (const k of cls) { for (let j = start; j < start + k - 1; j++) P.push([j, j + 1]); start += k; }
  const ans = cls.reduce((a, k) => a + k * k, 0);
  add('types', BOARD, `On A = {1, …, ${m}}, how many ordered pairs are in the smallest equivalence relation containing ${pairs(P)}?`, ans, [P.length * 2 + m, m * m, ans - m],
    `The given pairs join the elements into classes of sizes ${cls.join(', ')}${cls.reduce((a, b) => a + b, 0) < m ? ' (the rest stay single)' : ''}. Each class of size k gives k² pairs: ${cls.map(k => k + '²').join(' + ')} = ${ans}.`,
    { kind: 'eqClosure', m, pairs: P }, ['classes']);
}
for (const m of [4, 5, 6]) {
  const B = [1, 1, 2, 5, 15, 52, 203];
  add('types', TOP, `How many equivalence relations on {1, 2, …, ${m}} have 1 and 2 in the same class?`, B[m - 1], [B[m], B[m] - B[m - 1] + 1, 2 ** (m - 1)],
    `Glue 1 and 2 together into one element. Then any partition of the ${m - 1} resulting elements gives one such relation: Bell number B(${m - 1}) = ${B[m - 1]}.`,
    { kind: 'eqWithPair', m }, ['bell-numbers'], 'challenge');
}
for (const [m, k] of [[4, 2], [5, 2], [5, 3], [6, 3], [4, 3]]) {
  const S2 = (n, kk) => (kk === 0 ? (n === 0 ? 1 : 0) : n === 0 ? 0 : kk * S2(n - 1, kk) + S2(n - 1, kk - 1));
  const ans = S2(m, k);
  add('types', TOP, `How many equivalence relations on a ${m}-element set have exactly ${k} equivalence classes?`, ans, [C(m, k), S2(m, k - 1) || ans + 3, ans + k],
    `This is the number of ways to split ${m} elements into ${k} non-empty groups, the Stirling number S(${m}, ${k}). Using S(n, k) = k·S(n − 1, k) + S(n − 1, k − 1): S(${m}, ${k}) = ${ans}.`,
    { kind: 'eqClasses', m, k }, ['stirling'], 'challenge');
}

// ================= fun: challenge =================
for (const [p, q, rr] of [[-2, 1, 4], [-3, 0, 5], [-1, 2, 6], [-4, -1, 3]]) {
  const lo = -8, hi = 8; let cnt = 0;
  for (let x = lo; x <= hi; x++) if ((x - p) * (x - q) * (x - rr) >= 0) cnt++;
  add('fun', TOP, `How many integers x with −8 ≤ x ≤ 8 lie in the domain of f(x) = √((x ${p < 0 ? '+ ' + -p : '− ' + p})(x ${q < 0 ? '+ ' + -q : q === 0 ? '− 0' : '− ' + q})(x − ${rr}))?`.replace('(x − 0)', 'x'),
    cnt, [cnt - 1, cnt + 2, rr - p + 1],
    `Sign chart of the cubic with roots ${F(p)}, ${F(q)}, ${rr}: it is ≥ 0 on [${F(p)}, ${F(q)}] and on [${rr}, ∞). Integers from ${F(p)} to ${F(q)}: ${q - p + 1}; from ${rr} to 8: ${8 - rr + 1}. Total ${cnt}.`,
    { kind: 'cubicDomain', p, q, r: rr, s: 1, lo, hi }, ['sign-chart'], 'challenge');
}
for (const [P, Q, N] of [[2, 3, 60], [2, 5, 50], [3, 4, 60], [2, 3, 100]]) {
  let cnt = 0; for (let k = 1; k <= N; k++) if (Math.floor(k / P) + Math.floor(k / Q) === Math.floor((k * (P + Q)) / (P * Q))) cnt++;
  add('fun', TOP, `For how many integers n with 1 ≤ n ≤ ${N} is ⌊n/${P}⌋ + ⌊n/${Q}⌋ = ⌊${P + Q}n/${P * Q}⌋?`, cnt, [Math.floor(N / (P * Q)), cnt + 4, N - cnt],
    `Write n = ${P * Q}k + t with 0 ≤ t < ${P * Q}. The equation holds or fails depending only on t, so check t = 0, …, ${P * Q - 1} once and count how often each good t appears up to ${N}. The total is ${cnt}.`,
    { kind: 'floorSum', N, p: P, q: Q }, ['greatest-integer'], 'challenge');
}
for (const N of [50, 100, 120]) {
  let cnt = 0; for (let k = 1; k <= N; k++) if (k % Math.floor(Math.sqrt(k + 1e-9)) === 0) cnt++;
  add('fun', TOP, `For how many integers n with 1 ≤ n ≤ ${N} does ⌊√n⌋ divide n?`, cnt, [Math.floor(Math.sqrt(N)) * 2, cnt - 3, cnt + 3],
    `For ⌊√n⌋ = k, n runs from k² to k² + 2k. The multiples of k there are k², k² + k and k² + 2k: three each. Count these blocks up to ${N}, taking only the part of the last block that fits: ${cnt}.`,
    { kind: 'sqrtDivides', N }, ['greatest-integer'], 'challenge');
}
for (const [bq, cq, lo, hi] of [[-4, 5, -3, 7], [2, -3, -6, 4], [-6, 2, 0, 10]]) {
  const vals = new Set(); for (let x = lo; x <= hi; x++) vals.add(x * x + bq * x + cq);
  add('fun', ADV, `f(x) = x² ${bq < 0 ? '− ' + -bq : '+ ' + bq}x ${cq < 0 ? '− ' + -cq : '+ ' + cq} on the integers x = ${F(lo)}, …, ${hi}. How many different values does f take?`, vals.size,
    [hi - lo + 1, vals.size - 2, Math.ceil((hi - lo + 1) / 2)],
    `f is symmetric about x = ${F(-bq / 2)}: f(${F(-bq / 2)} + t) = f(${F(-bq / 2)} − t). Values repeat in mirror pairs, so count the distinct distances from ${F(-bq / 2)}: ${vals.size} values.`,
    { kind: 'rangeQuadInt', b: bq, c: cq, lo, hi }, ['range']);
}

// ================= onto: JEE Main / Advanced gaps, challenge =================
for (const [m, k] of [[4, 3], [5, 2], [6, 2], [4, 2], [6, 3]]) {
  const ans = k === 2 ? 2 ** m - 2 : 3 ** m - 3 * 2 ** m + 3;
  add('onto', MAIN, `How many onto functions are there from a ${m}-element set to a ${k}-element set?`, ans, [k ** m, k ** m - k, C(m, k) * fact(k)],
    k === 2 ? `All 2^${m} = ${2 ** m} functions, minus the 2 constant ones: ${ans}.` : `3^${m} − 3·2^${m} + 3 = ${3 ** m} − ${3 * 2 ** m} + 3 = ${ans} (remove functions missing an output, add back those missing two).`,
    { kind: 'surjections', m, n: k }, ['onto']);
}
for (const [m, k] of [[3, 6], [4, 6], [2, 7]]) {
  const ans = fact(k) / fact(k - m);
  add('onto', MAIN, `How many one-one functions are there from {1, …, ${m}} to {1, …, ${k}}?`, ans, [k ** m, C(k, m), ans / 2],
    `${Array.from({ length: m }, (_, i) => k - i).join(' × ')} = ${ans}: each input avoids the outputs already used.`, { kind: 'injections', m, n: k }, ['one-one']);
}
for (const n2 of [4, 5]) {
  const D = [1, 0, 1, 2, 9, 44, 265];
  add('onto', ADV, `How many bijections f of {1, …, ${n2}} satisfy f(i) ≠ i for every i?`, D[n2], [fact(n2) - 1, fact(n2 - 1), D[n2 - 1] * n2],
    `These are derangements. Dₙ = (n − 1)(Dₙ₋₁ + Dₙ₋₂) with D₁ = 0, D₂ = 1 gives D₃ = 2, D₄ = 9, D₅ = 44. So the answer is ${D[n2]}.`,
    { kind: 'derangements', n: n2 }, ['derangements']);
}
for (const n2 of [3, 4, 5]) {
  const I = [1, 1, 2, 4, 10, 26];
  add('onto', ADV, `How many functions f : {1, …, ${n2}} → {1, …, ${n2}} satisfy f(f(x)) = x for every x?`, I[n2], [fact(n2), 2 ** (n2 - 1), I[n2] - 1],
    `f must be built from fixed points and disjoint swaps. Count by the number of swaps: ${n2 === 3 ? '1 + 3 = 4' : n2 === 4 ? '1 + 6 + 3 = 10' : '1 + 10 + 15 = 26'}.`,
    { kind: 'involutions', n: n2 }, ['involutions']);
}
for (const [m, k] of [[3, 5], [3, 6], [2, 6], [4, 6]]) {
  add('onto', ADV, `How many strictly increasing functions are there from {1, …, ${m}} to {1, …, ${k}}?`, C(k, m), [fact(k) / fact(k - m), k ** m, C(k + m - 1, m)],
    `Choose the ${m} different values: C(${k}, ${m}) = ${C(k, m)}. They can be placed in increasing order in only one way.`,
    { kind: 'increasingFns', m, n: k }, ['monotonic']);
}
for (const n2 of [3, 4]) {
  const ans = [0, 1, 3, 10, 41][n2];
  add('onto', TOP, `How many functions f : {1, …, ${n2}} → {1, …, ${n2}} satisfy f(f(x)) = f(x) for every x?`, ans, [2 ** n2, fact(n2), n2 ** (n2 - 1)],
    `f(f(x)) = f(x) means every value of f is a fixed point. Choose the set of fixed points (size k), then send each other element to one of them: Σ C(${n2}, k)·k^(${n2} − k) = ${ans}.`,
    { kind: 'idempotent', n: n2 }, ['idempotent'], 'challenge');
}
for (const [m, k] of [[5, 3], [4, 3], [5, 2]]) {
  let ans = 0; { const f = []; const go = i => { if (i === m) { if (f[0] === 0 && new Set(f).size === k) ans++; return; } for (let v = 0; v < k; v++) { f[i] = v; go(i + 1); } }; go(0); }
  add('onto', TOP, `How many onto functions f : {1, …, ${m}} → {1, …, ${k}} satisfy f(1) = 1?`, ans, [ans * k, k ** (m - 1), ans + k],
    `By symmetry, the onto functions split equally by the value of f(1). There are ${ans * k} onto functions in all, so ${ans * k} ÷ ${k} = ${ans}.`,
    { kind: 'ontoFixed', m, n: k }, ['onto'], 'challenge');
}
for (const n2 of [3, 4]) {
  let ans = 1; for (let i = 0; i < n2; i++) ans *= n2 - i;
  add('onto', TOP, `How many functions f : {1, …, ${n2}} → {1, …, ${n2}} satisfy f(i) ≥ i for every i?`, ans, [C(2 * n2 - 1, n2), 2 ** n2, n2 ** n2],
    `f(1) has ${n2} choices, f(2) has ${n2 - 1}, …, f(${n2}) has 1. The choices are independent, so ${Array.from({ length: n2 }, (_, i) => n2 - i).join(' × ')} = ${ans}.`,
    { kind: 'geqIndex', n: n2 }, ['counting'], 'challenge');
}

// ================= comp: challenge =================
for (const n2 of [3, 4, 5]) {
  const ans = [1, 1, 1, 3, 9, 21][n2];
  add('comp', TOP, `How many functions f : {1, …, ${n2}} → {1, …, ${n2}} satisfy f(f(f(x))) = x for every x?`, ans, [fact(n2), 2, ans + 2],
    `f must be a bijection made of fixed points and 3-cycles. A 3-cycle on 3 chosen elements can go 2 ways. ${n2 === 3 ? 'Identity: 1; one 3-cycle: 2. Total 3.' : n2 === 4 ? 'Identity: 1; one 3-cycle: C(4, 3) × 2 = 8. Total 9.' : 'Identity: 1; one 3-cycle: C(5, 3) × 2 = 20. Total 21.'}`,
    { kind: 'orderThree', n: n2 }, ['cycles'], 'challenge');
}
for (const [a, b, c, d, x0, steps, desc] of [
  [0, 1, -1, 1, 2, 100, 'f(x) = 1/(1 − x)'], [0, 1, -1, 1, 3, 2026, 'f(x) = 1/(1 − x)'], [1, -1, 1, 1, 2, 2026, 'f(x) = (x − 1)/(x + 1)'], [1, -1, 1, 1, 3, 99, 'f(x) = (x − 1)/(x + 1)'],
]) {
  let x = x0; const seq = [x]; for (let i = 0; i < 6; i++) { x = (a * x + b) / (c * x + d); seq.push(x); }
  const period = seq.findIndex((v, i) => i > 0 && Math.abs(v - x0) < 1e-12);
  let y = x0; for (let i = 0; i < steps % period; i++) y = (a * y + b) / (c * y + d);
  const fr = v => { for (let q = 1; q <= 12; q++) { const p = Math.round(v * q); if (Math.abs(p / q - v) < 1e-9) return q === 1 ? String(p) : `${p}/${q}`; } return String(v); };
  const others = [...new Set(seq.slice(0, period).map(fr))].filter(s => s !== fr(y));
  add('comp', TOP, `${desc}. Let fⁿ mean f applied n times. Find f^${steps}(${x0}).`, fr(y).replace('-', '−'), [...others, '0', '1', '−1'].filter(s => s !== fr(y)).map(s => s.replace('-', '−')),
    `Apply f repeatedly to ${x0}: ${seq.slice(0, period + 1).map(fr).join(' → ')}. The values repeat every ${period} steps. ${steps} = ${period} × ${Math.floor(steps / period)} + ${steps % period}, so f^${steps}(${x0}) = f^${steps % period}(${x0}) = ${fr(y)}.`.replace(/-/g, '−'),
    { kind: 'iterateMobius', a, b, c, d, x: x0, n: steps }, ['periodic'], 'challenge');
}
for (const [a, b, c, d] of [[2, 3, 3, 6], [3, -1, 2, 1], [4, 1, 7, 2]]) {
  const cnt = (a * d + b) === (c * b + d) ? 101 : 0;
  const ok = (a * d + b) === (c * b + d);
  add('comp', ADV, `f(x) = ${a}x ${b < 0 ? '− ' + -b : '+ ' + b} and g(x) = ${c}x ${d < 0 ? '− ' + -d : '+ ' + d}. For how many integers x with −50 ≤ x ≤ 50 is f(g(x)) = g(f(x))?`,
    cnt, ok ? [0, 1, 50] : [101, 1, 50],
    `f(g(x)) = ${a}(${c}x ${d < 0 ? '− ' + -d : '+ ' + d}) ${b < 0 ? '− ' + -b : '+ ' + b} = ${a * c}x ${a * d + b < 0 ? '− ' + -(a * d + b) : '+ ' + (a * d + b)}; g(f(x)) = ${c * a}x ${c * b + d < 0 ? '− ' + -(c * b + d) : '+ ' + (c * b + d)}. The x-terms match, so the two are equal for ${ok ? 'every x: all 101 integers' : 'no x, since the constants differ: 0 integers'}.`,
    { kind: 'composeEqual', a, b, c, d }, ['commuting']);
}

writeFileSync(new URL('../packs/maths-srf/questions.tiers.json', import.meta.url), JSON.stringify(items, null, 2) + '\n');
const by = {}; items.forEach(i => { const k = `${i.subTopicId}:${i.tier ?? (i.b < 6.5 ? 'board' : i.b < 7.5 ? 'topic' : i.b < 8.5 ? 'main' : 'adv')}`; by[k] = (by[k] ?? 0) + 1; });
console.log(`${items.length} tier questions:`, Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', '));
