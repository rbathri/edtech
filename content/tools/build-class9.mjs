// Extra Class 9-10 questions (level 4) for the Sets ladder: intervals, absolute value and two-set counting.
// Usage: node content/tools/build-class9.mjs. check-bank.mjs re-solves every item.
import { writeFileSync } from 'node:fs';
import { rng, int, shuffle, options } from './lib.mjs';

const r = rng(20261209);
const items = [], stems = new Set();
let n = 0;
const F = x => (x < 0 ? '−' + -x : String(x));
const jit = b => +(b + (r() - 0.5) * 0.4).toFixed(2);

function add(sub, b, stem, ans, distractors, solution, check, tags) {
  if (stems.has(stem)) return false; stems.add(stem);
  const opts = options(F(ans), distractors.filter(d => d >= 0).map(F), [ans + 1, ans - 1, ans + 2, ans * 2].map(F));
  const order = shuffle(r, [0, 1, 2, 3]);
  items.push({ id: `srf-${sub}-c9-${String(++n).padStart(3, '0')}`, subTopicId: sub, a: 1.7, b: jit(b), c: 0.25,
    stem, options: order.map(i => opts[i]), answerIndex: order.indexOf(0), solution, status: 'approved', source: 'claude_generated', tags, check });
  return true;
}
const until = (k, f) => { let made = 0, tries = 0; while (made < k && tries++ < 500) if (f(made)) made++; };
const lo = x => (x === '[' ? 'includes' : 'leaves out');

// Integers in the overlap of two intervals
until(5, i => {
  const a = int(r, -8, 2), b = a + int(r, 6, 12), c = a + int(r, 2, 5), d = b + int(r, 1, 6);
  const lo1 = i % 2 ? '[' : '(', hi1 = ']', lo2 = i % 3 ? '(' : '[', hi2 = i % 2 ? ')' : ']';
  const from = Math.max(lo1 === '[' ? a : a + 1, lo2 === '[' ? c : c + 1), to = Math.min(hi1 === ']' ? b : b - 1, hi2 === ']' ? d : d - 1);
  const ans = Math.max(0, to - from + 1);
  return add('numsets', 4.2, `How many integers lie in ${lo1}${F(a)}, ${F(b)}${hi1} ∩ ${lo2}${F(c)}, ${F(d)}${hi2}?`, ans, [ans + 2, b - a + 1, d - a],
    `The overlap starts at the larger left end and stops at the smaller right end. ${lo1}${F(a)} ${lo(lo1)} ${F(a)}; ${lo2}${F(c)} ${lo(lo2)} ${F(c)}. The common integers run from ${F(from)} to ${F(to)}: ${ans} in all.`,
    { kind: 'intervalIntersect', a, b, c, d, lo1, hi1, lo2, hi2 }, ['intervals']);
});

// Absolute value as an interval
until(6, i => {
  const p = int(r, -6, 6), q = int(r, 2, 7), strict = i % 2 === 1;
  const ans = strict ? 2 * q - 1 : 2 * q + 1;
  return add('numsets', 4.3, `How many integers x satisfy |x ${p < 0 ? '+ ' + -p : '− ' + p}| ${strict ? '<' : '≤'} ${q}?`.replace('− 0', '− 0'), ans, [strict ? 2 * q + 1 : 2 * q - 1, 2 * q, q],
    `|x − ${F(p)}| ${strict ? '<' : '≤'} ${q} means ${F(p - q)} ${strict ? '<' : '≤'} x ${strict ? '<' : '≤'} ${F(p + q)}, the interval ${strict ? '(' : '['}${F(p - q)}, ${F(p + q)}${strict ? ')' : ']'}. It holds ${ans} integers.`,
    { kind: 'absWithin', p, q, strict }, ['intervals', 'absolute value']);
});

// Two-set word problems (Class 9-10 style)
const topics = [['play cricket', 'play football'], ['take Hindi', 'take Sanskrit'], ['like tea', 'like coffee'], ['read English newspapers', 'read Hindi newspapers'], ['joined the science club', 'joined the maths club'], ['have a cycle', 'have a scooter']];
until(6, i => {
  const [x, y] = topics[i % topics.length], both = int(r, 4, 15), a = both + int(r, 6, 25), b = both + int(r, 6, 25), u = a + b - both;
  return add('venn', 4.1, `In a class, ${a} students ${x}, ${b} ${y}, and ${u} are in at least one of the two groups. How many are in both?`, both, [a + b, u - a, u - b + 1],
    `n(A ∩ B) = n(A) + n(B) − n(A ∪ B) = ${a} + ${b} − ${u} = ${both}.`, { kind: 'bothFromUnion', a, b, u }, ['word problem']);
});
until(6, i => {
  const [x, y] = topics[(i + 2) % topics.length], both = int(r, 3, 12), a = both + int(r, 5, 20), b = both + int(r, 5, 20), u = a + b - both;
  return add('venn', 4.4, `${a} people ${x} and ${b} ${y}. ${u} people are in at least one of the two groups. How many ${x} but not the other?`, a - both, [a, u - a, both],
    `Both = ${a} + ${b} − ${u} = ${both}. Only the first = ${a} − ${both} = ${a - both}.`, { kind: 'onlyA', a, b, u }, ['word problem', 'difference']);
});
until(5, i => {
  const [x, y] = topics[(i + 4) % topics.length], c = int(r, 3, 12), a = c + int(r, 5, 20), b = c + int(r, 5, 20);
  return add('venn', 4.6, `${a} students ${x}, ${b} ${y} and ${c} are in both groups. How many are in exactly one of the two groups?`, a + b - 2 * c, [a + b - c, a + b, a - c],
    `Exactly one = only the first + only the second = (${a} − ${c}) + (${b} − ${c}) = ${a + b - 2 * c}.`, { kind: 'exactlyOne', a, b, c }, ['word problem']);
});

writeFileSync(new URL('../packs/maths-srf/questions.class9.json', import.meta.url), JSON.stringify(items, null, 1) + '\n');
console.log(`wrote ${items.length} Class 9-10 items`);
