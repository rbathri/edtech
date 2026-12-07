// Builds the Class 6 to 8 question bank for the Sets ladder.
// Usage: node content/tools/build-foundation.mjs   (from code/)
// Computed items store their kind and parameters in `check`, so check-bank.mjs can re-solve them independently.
import { writeFileSync } from 'node:fs';
import { rng, int, pick, shuffle, roster, rosterOrEmpty, options } from './lib.mjs';

const r = rng(20261207);
const items = [];
let n = 0;
const stems = new Set();
function add(sub, b, stem, opts, solution, check, source = 'claude_generated', tags = []) {
  if (stems.has(stem)) return; // same random draw twice: skip it
  stems.add(stem);
  const order = shuffle(r, opts.map((o, i) => i));
  items.push({
    id: `srf-${sub}-f${String(++n).padStart(3, '0')}`, subTopicId: sub, a: 1.7, b: +b.toFixed(2), c: 0.25,
    stem, options: order.map(i => opts[i]), answerIndex: order.indexOf(0), solution,
    status: 'approved', source, tags, ...(check ? { check } : {}),
  });
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ---------- Class 6 (level 1) ----------
const words = ['MATHEMATICS', 'SCHOOL', 'BANANA', 'INDIA', 'COMMITTEE', 'MISSISSIPPI', 'ALLAHABAD', 'KOLKATA', 'BEGINNING', 'SUCCESS', 'PEPPER', 'ASSASSINATION'];
for (const w of shuffle(r, words).slice(0, 9)) {
  const k = new Set(w).size;
  add('setbasic', 1.0, `Write the set of letters of the word “${w}” in roster form. How many elements does the set have?`,
    options(k, [w.length, k + 1, k - 1], [k + 2]),
    `In a set, each letter is written only once. The distinct letters are {${[...new Set(w)].join(', ')}}, so the set has ${k} elements.`,
    { kind: 'distinctLetters', word: w }, 'claude_generated', ['roster']);
}
const builders = [
  ['natLess', n => `{x : x is a natural number and x < ${n}}`, n => n - 1, n => `Natural numbers start at 1, so the set is {1, 2, …, ${n - 1}}: ${n - 1} elements.`],
  ['wholeLeq', n => `{x : x is a whole number and x ≤ ${n}}`, n => n + 1, n => `Whole numbers start at 0, so the set is {0, 1, …, ${n}}: ${n + 1} elements.`],
  ['evenNatLess', n => `{x : x is an even natural number and x < ${n}}`, n => Math.floor((n - 1) / 2), n => `The even natural numbers below ${n} are 2, 4, …: ${Math.floor((n - 1) / 2)} elements.`],
];
for (let i = 0; i < 10; i++) {
  const [kind, text, count, sol] = builders[i % 3], m = int(r, 6, 20), k = count(m);
  add('setbasic', 1.1, `How many elements are in the set ${text(m)}?`, options(k, [k + 1, k - 1, m], [k + 2, m + 1]), sol(m), { kind, n: m }, 'claude_generated', ['set-builder']);
}
for (let i = 0; i < 6; i++) {
  const k = int(r, 3, 9), a = int(r, 1, 20), b = a + int(r, 15, 40), c = Math.floor(b / k) - Math.floor((a - 1) / k);
  add('setbasic', 1.3, `How many elements are in the set {x : x is a multiple of ${k} and ${a} ≤ x ≤ ${b}}?`,
    options(c, [c + 1, c - 1, Math.floor(b / k)], [c + 2]),
    `Multiples of ${k} up to ${b}: ${Math.floor(b / k)}. Multiples of ${k} below ${a}: ${Math.floor((a - 1) / k)}. So ${Math.floor(b / k)} − ${Math.floor((a - 1) / k)} = ${c}.`,
    { kind: 'multiplesInRange', k, a, b }, 'claude_generated', ['set-builder', 'counting']);
}
for (let i = 0; i < 6; i++) {
  const a = int(r, 2, 9), b = int(r, 2, 9), c = a + b - 1;
  add('numsets', 1.0, `How many integers lie strictly between −${a} and ${b}?`, options(c, [a + b, a + b + 1, c - 1]),
    `The integers are −${a - 1}, …, 0, …, ${b - 1}. That is ${a - 1} negative integers, zero, and ${b - 1} positive integers: ${a - 1} + 1 + ${b - 1} = ${c}.`,
    { kind: 'integersBetween', a, b }, 'claude_generated', ['integers']);
}
const auth1 = [
  ['setbasic', 0.8, 'Which of these is a set (a well-defined collection)?', ['The vowels of the English alphabet', 'The tall students in your class', 'The good films of 2025', 'The beautiful cities of India'], 'A set must be well defined: anyone can tell whether an object belongs. “Vowels” is clear; “tall”, “good” and “beautiful” depend on opinion.'],
  ['setbasic', 0.9, 'If A = {2, 4, 6, 8}, which statement is true?', ['4 ∈ A', '5 ∈ A', '2 ∉ A', '8 ∉ A'], '“∈” means “belongs to”. 4 is listed in A, so 4 ∈ A. 5 is not in A, and 2 and 8 are in A.'],
  ['setbasic', 1.0, 'Which of these sets is empty?', ['{x : x is a natural number and x < 1}', '{x : x is a whole number and x < 1}', '{x : x is an even prime number}', '{0}'], 'No natural number is less than 1. The second set is {0}, the third is {2}, and {0} has one element, 0.'],
  ['setbasic', 1.0, 'Which of these sets is infinite?', ['The set of even natural numbers', 'The set of months in a year', 'The set of students in your school', 'The set of letters in “INDIA”'], 'Even natural numbers 2, 4, 6, … never end. The other sets can be counted to an end.'],
  ['setbasic', 1.1, 'A = {1, 2, 3} and B = {3, 1, 2}. Which is true?', ['A = B', 'A ≠ B because the order is different', 'B has more elements than A', 'A and B have no common elements'], 'Two sets are equal when they have exactly the same elements. Order does not matter in a set.'],
  ['setbasic', 1.1, 'Which is the roster form of {x : x is a prime number less than 12}?', ['{2, 3, 5, 7, 11}', '{1, 2, 3, 5, 7, 11}', '{3, 5, 7, 11}', '{2, 3, 5, 7, 9, 11}'], '1 is not prime, 9 = 3 × 3 is not prime, and 2 is the only even prime. So the primes below 12 are 2, 3, 5, 7, 11.'],
  ['setbasic', 1.2, 'Which set-builder form describes {1, 4, 9, 16, 25}?', ['{x : x = n², n is a natural number and n ≤ 5}', '{x : x is an odd number and x ≤ 25}', '{x : x = 2n, n ≤ 5}', '{x : x is a natural number and x ≤ 25}'], 'The elements are 1², 2², 3², 4², 5².'],
  ['numsets', 0.9, 'Which number is a whole number but not a natural number?', ['0', '1', '−1', '½'], 'Natural numbers are 1, 2, 3, …; whole numbers add 0. −1 and ½ are not whole numbers.'],
  ['numsets', 1.0, 'Which of these is true?', ['Every natural number is a whole number', 'Every whole number is a natural number', 'Every integer is a whole number', '0 is a natural number'], 'Whole numbers are {0, 1, 2, …}, which contains all natural numbers {1, 2, 3, …}. 0 is whole but not natural, and negative integers are not whole.'],
  ['numsets', 1.2, 'Which set has exactly the integers that are not whole numbers?', ['{…, −3, −2, −1}', '{0, 1, 2, …}', '{…, −2, −1, 0}', '{1, 2, 3, …}'], 'Whole numbers are 0, 1, 2, …, so the integers left over are the negative integers.'],
];
for (const [s, b, q, o, sol] of auth1) add(s, b, q, o, sol, null, 'claude_authored');

// ---------- Class 7 (level 2) ----------
function randSet(lo, hi, size) { return shuffle(r, range(lo, hi)).slice(0, size).sort((x, y) => x - y); }
for (let i = 0; i < 14; i++) {
  let A, B, I, U;
  do { A = randSet(1, 12, int(r, 4, 6)); B = randSet(1, 12, int(r, 4, 6)); I = A.filter(x => B.includes(x)); U = [...new Set([...A, ...B])]; } while (I.length < 1 || I.length === A.length || I.length === B.length);
  const AmB = A.filter(x => !B.includes(x)), BmA = B.filter(x => !A.includes(x));
  const kind = ['union', 'intersection', 'unionCount', 'intersectionCount'][i % 4];
  const head = `A = ${roster(A)} and B = ${roster(B)}.`;
  if (kind === 'union') add('setop', 2.0, `${head} Find A ∪ B.`, options(roster(U), [roster(I), rosterOrEmpty(AmB), rosterOrEmpty(BmA)], [roster([...U, 13])]), `A ∪ B has every element that is in A or in B (or both), each once: ${roster(U)}.`, { kind, A, B }, 'claude_generated', ['union']);
  if (kind === 'intersection') add('setop', 2.0, `${head} Find A ∩ B.`, options(roster(I), [roster(U), rosterOrEmpty(AmB), rosterOrEmpty(BmA)], ['∅']), `A ∩ B has only the elements that are in both A and B: ${roster(I)}.`, { kind, A, B }, 'claude_generated', ['intersection']);
  if (kind === 'unionCount') add('setop', 2.2, `${head} How many elements are in A ∪ B?`, options(U.length, [A.length + B.length, I.length, U.length + 1], [U.length - 1]), `A ∪ B = ${roster(U)}, which has ${U.length} elements. Common elements are counted once, so it is ${A.length} + ${B.length} − ${I.length} = ${U.length}.`, { kind, A, B }, 'claude_generated', ['union', 'counting']);
  if (kind === 'intersectionCount') add('setop', 2.1, `${head} How many elements are in A ∩ B?`, options(I.length, [U.length, I.length + 1, A.length], [B.length, I.length + 2]), `A ∩ B = ${roster(I)}, which has ${I.length} element${I.length > 1 ? 's' : ''}.`, { kind, A, B }, 'claude_generated', ['intersection', 'counting']);
}
for (let i = 0; i < 8; i++) {
  const B = randSet(1, 15, 6), out = range(1, 15).filter(x => !B.includes(x));
  const good = shuffle(r, B).slice(0, int(r, 2, 3)).sort((x, y) => x - y);
  const bad = [0, 1, 2].map(() => { const s = shuffle(r, B).slice(0, int(r, 1, 2)); s.push(pick(r, out)); return roster(s); });
  add('setop', 2.1, `B = ${roster(B)}. Which of these is a subset of B?`, options(roster(good), bad, [roster([pick(r, out), pick(r, out) + 20])]),
    `A set is a subset of B when every one of its elements is in B. Only ${roster(good)} passes; each other option has an element that is not in B.`,
    { kind: 'subsetPick', B }, 'claude_generated', ['subset']);
}
for (let i = 0; i < 6; i++) {
  const p = pick(r, [2, 3, 4]), q = pick(r, [3, 5, 6].filter(x => x !== p)), N = int(r, 20, 40);
  const g = (x, y) => (y ? g(y, x % y) : x), l = (p * q) / g(p, q), c = Math.floor(N / l);
  add('setop', 2.4, `A is the set of multiples of ${p} from 1 to ${N}, and B is the set of multiples of ${q} from 1 to ${N}. How many elements are in A ∩ B?`,
    options(c, [Math.floor(N / (p * q)) === c ? c + 2 : Math.floor(N / (p * q)), c + 1, Math.floor(N / p)], [c - 1, c + 3]),
    `A ∩ B holds the numbers that are multiples of both ${p} and ${q}, which are the multiples of ${l} (their LCM). There are ${c} of them up to ${N}.`,
    { kind: 'multiplesBoth', p, q, N }, 'claude_generated', ['intersection', 'lcm']);
}
for (let i = 0; i < 4; i++) {
  const a = int(r, 3, 12), b = int(r, 3, 12), c = a + b + 1;
  add('numsets', 2.0, `How many integers x satisfy −${a} ≤ x ≤ ${b}?`, options(c, [a + b, a + b - 1, c + 1]),
    `From −${a} to −1 there are ${a} integers, then 0, then 1 to ${b}: ${a} + 1 + ${b} = ${c}.`, { kind: 'integersInclusive', a, b }, 'claude_generated', ['integers']);
}
const auth2 = [
  ['setop', 1.8, 'Which is true for every set A?', ['∅ ⊂ A', 'A ⊂ ∅', 'A ∩ A = ∅', 'A ∪ ∅ = ∅'], 'The empty set has no element that could fail to be in A, so ∅ is a subset of every set. Also A ∩ A = A and A ∪ ∅ = A.'],
  ['setop', 1.9, 'If A ⊂ B, then A ∩ B equals:', ['A', 'B', '∅', 'A ∪ B'], 'Every element of A is already in B, so the common part is all of A.'],
  ['setop', 1.9, 'If A ⊂ B, then A ∪ B equals:', ['B', 'A', '∅', 'A ∩ B'], 'Joining A to B adds nothing new, because A is already inside B.'],
  ['setop', 2.0, 'For any set A, A ∩ ∅ equals:', ['∅', 'A', '{0}', 'Cannot be found'], 'The empty set has no elements, so nothing can be common to A and ∅.'],
  ['setop', 2.2, 'In a Venn diagram, the region common to circles A and B shows:', ['A ∩ B', 'A ∪ B', 'Elements in neither set', 'Elements only in A'], 'The overlap holds elements that belong to both sets, which is the intersection.'],
  ['numsets', 1.8, 'Which number is an integer but not a whole number?', ['−4', '0', '7', '⅔'], 'Whole numbers are 0, 1, 2, …. −4 is an integer that is not whole; ⅔ is not an integer.'],
  ['numsets', 2.2, 'Which of these is a rational number?', ['−7/3', '√2', 'π', '√3'], 'A rational number can be written as p/q with integers p, q and q ≠ 0. √2, √3 and π cannot.'],
];
for (const [s, b, q, o, sol] of auth2) add(s, b, q, o, sol, null, 'claude_authored');

// ---------- Class 8 (level 3) ----------
const games = [['cricket', 'football'], ['chess', 'carrom'], ['Hindi', 'Sanskrit'], ['tea', 'coffee'], ['music', 'dance']];
for (let i = 0; i < 12; i++) {
  const [x, y] = pick(r, games), c = int(r, 3, 12), a = c + int(r, 5, 20), b = c + int(r, 5, 20), N = a + b - c + int(r, 2, 15);
  const kind = ['atLeastOne', 'neither', 'onlyFirst'][i % 3];
  const head = `In a group of ${N} students, ${a} like ${x}, ${b} like ${y} and ${c} like both.`;
  if (kind === 'atLeastOne') add('venn', 3.0, `${head} How many like at least one of the two?`, options(a + b - c, [a + b, a + b - 2 * c, N - c]), `n(A ∪ B) = n(A) + n(B) − n(A ∩ B) = ${a} + ${b} − ${c} = ${a + b - c}.`, { kind, N, a, b, c }, 'claude_generated', ['venn', 'word-problem']);
  if (kind === 'neither') add('venn', 3.2, `${head} How many like neither?`, options(N - (a + b - c), [N - a - b, N - (a + b - c) + c, a + b - c], [N - c]), `At least one: ${a} + ${b} − ${c} = ${a + b - c}. Neither: ${N} − ${a + b - c} = ${N - (a + b - c)}.`, { kind, N, a, b, c }, 'claude_generated', ['venn', 'complement', 'word-problem']);
  if (kind === 'onlyFirst') add('venn', 3.1, `${head} How many like only ${x}?`, options(a - c, [a, a + c, b - c]), `Those who like ${x} include the ${c} who like both, so only ${x}: ${a} − ${c} = ${a - c}.`, { kind, N, a, b, c }, 'claude_generated', ['venn', 'word-problem']);
}
for (let i = 0; i < 6; i++) {
  const N = int(r, 15, 40), k = pick(r, [2, 3, 4, 5]), c = N - Math.floor(N / k);
  add('venn', 2.9, `U = {1, 2, 3, …, ${N}} and A = {x ∈ U : x is a multiple of ${k}}. How many elements are in A′ (the complement of A)?`,
    options(c, [Math.floor(N / k), c + 1, N], [c - 1]), `n(A) = ${Math.floor(N / k)}, so n(A′) = n(U) − n(A) = ${N} − ${Math.floor(N / k)} = ${c}.`, { kind: 'complementCount', N, k }, 'claude_generated', ['complement']);
}
for (let i = 0; i < 6; i++) {
  let A, B, D;
  do { A = randSet(1, 12, 6); B = randSet(1, 12, 5); D = A.filter(x => !B.includes(x)); } while (D.length < 1 || D.length === A.length);
  const BmA = B.filter(x => !A.includes(x)), I = A.filter(x => B.includes(x));
  add('venn', 2.9, `A = ${roster(A)} and B = ${roster(B)}. Find A − B.`, options(roster(D), [rosterOrEmpty(BmA), roster(I), roster(A)], [roster(B)]),
    `A − B keeps the elements of A that are not in B: ${roster(D)}.`, { kind: 'difference', A, B }, 'claude_generated', ['difference']);
}
const ms = shuffle(r, [2, 3, 4, 5, 6]);
for (let i = 0; i < 5; i++) {
  const m = ms[i], proper = i % 2 === 1, ans = 2 ** m - (proper ? 1 : 0);
  add('venn', 3.3, `A set has ${m} elements. How many ${proper ? 'proper subsets' : 'subsets'} does it have?`,
    options(ans, [proper ? 2 ** m : 2 ** m - 1, 2 * m, m * m === ans ? m * m + 1 : m * m], [2 ** m + 1, m]),
    `Each element is either in or out of a subset, so there are 2^${m} = ${2 ** m} subsets${proper ? `. Leaving out the set itself gives ${ans} proper subsets` : ''}.`,
    { kind: proper ? 'properSubsets' : 'subsets', m }, 'claude_generated', ['subsets']);
}
for (let i = 0; i < 6; i++) {
  const a = int(r, 1, 9), b = int(r, 1, 9), c = int(r, -5, 15), d = int(r, -5, 15), x = c - a, y = d + b;
  add('pairs', 3.0, `If (x + ${a}, y − ${b}) = (${c}, ${d}), find x + y.`, options(x + y, [c + d, x - y, c + a + d - b], [x + y + 2]),
    `Equal ordered pairs have equal first parts and equal second parts: x + ${a} = ${c}, so x = ${x}; y − ${b} = ${d}, so y = ${y}. x + y = ${x + y}.`,
    { kind: 'pairEquality', a, b, c, d }, 'claude_generated', ['ordered-pairs']);
}
const quad = (p, q) => (p > 0 ? (q > 0 ? 'First quadrant' : 'Fourth quadrant') : q > 0 ? 'Second quadrant' : 'Third quadrant');
for (let i = 0; i < 5; i++) {
  const p = pick(r, [-1, 1]) * int(r, 1, 9), q = pick(r, [-1, 1]) * int(r, 1, 9);
  add('pairs', 2.8, `In which quadrant does the point (${p}, ${q}) lie?`, options(quad(p, q), ['First quadrant', 'Second quadrant', 'Third quadrant', 'Fourth quadrant'].filter(z => z !== quad(p, q))),
    `x = ${p} is ${p > 0 ? 'positive' : 'negative'} and y = ${q} is ${q > 0 ? 'positive' : 'negative'}, so the point is in the ${quad(p, q).toLowerCase()}.`,
    { kind: 'quadrant', p, q }, 'claude_generated', ['coordinates']);
}
for (let i = 0; i < 3; i++) {
  const p = int(r, -9, 9) || 4, q = (int(r, 1, 9)) * pick(r, [-1, 1]);
  add('pairs', 3.1, `What is the distance of the point (${p}, ${q}) from the x-axis?`, options(Math.abs(q), [Math.abs(p), Math.abs(p) + Math.abs(q), q < 0 ? q : -q], [Math.abs(q) + 1]),
    `The distance from the x-axis is the size of the y-coordinate: |${q}| = ${Math.abs(q)}.`, { kind: 'distanceXAxis', p, q }, 'claude_generated', ['coordinates']);
}
const auth3 = [
  ['pairs', 2.9, 'Which statement about ordered pairs is true?', ['(2, 3) ≠ (3, 2)', '(2, 3) = (3, 2)', '(2, 3) = {2, 3}', '(a, b) = (b, a) for all a, b'], 'In an ordered pair the order matters, so (2, 3) and (3, 2) are different points. A set {2, 3} has no order.'],
  ['venn', 3.0, 'For any set A inside a universal set U, A ∪ A′ equals:', ['U', 'A', '∅', 'A′'], 'Every element of U is either in A or not in A, so together they make all of U.'],
  ['venn', 3.1, 'For any set A inside a universal set U, A ∩ A′ equals:', ['∅', 'U', 'A', 'A′'], 'No element can be both in A and not in A.'],
  ['venn', 3.4, 'If n(U) = 50, n(A) = 20, n(B) = 25 and n(A ∩ B) = 10, then n((A ∪ B)′) is:', ['15', '35', '5', '25'], 'n(A ∪ B) = 20 + 25 − 10 = 35, so n((A ∪ B)′) = 50 − 35 = 15.'],
];
for (const [s, b, q, o, sol] of auth3) add(s, b, q, o, sol, null, 'claude_authored');

writeFileSync(new URL('../packs/maths-srf/questions.foundation.json', import.meta.url), JSON.stringify(items, null, 1) + '\n');
console.log(`wrote ${items.length} items`);
