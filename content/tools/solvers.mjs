// Brute-force re-solvers shared by check-bank.mjs (questions) and check-lessons.mjs (worked examples).
// Written separately from the generators: each answer is found again by enumeration where possible.
const fmt = xs => (xs.length ? '{' + [...xs].sort((a, b) => a - b).join(', ') + '}' : '∅');
const upto = (a, b) => { const o = []; for (let x = a; x <= b; x++) o.push(x); return o; };
export const solve = {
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
  threeExactlyTwo: c => { const S = makeSets(c), all = new Set(S.flatMap(s => [...s])); return [...all].filter(x => S.filter(s => s.has(x)).length === 2).length; },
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
export const norm = v => String(v).replace(/−/g, '-');

// ---- tier questions (build-tiers.mjs): brute force over every object being counted ----
const subsetsOf = n => { const o = []; for (let m = 0; m < 2 ** n; m++) o.push(m); return o; };   // bitmasks over {1..n}
const bitsum = (m, n) => { let s = 0; for (let i = 0; i < n; i++) if ((m >> i) & 1) s += i + 1; return s; };
const eachFunction = (m, n, cb) => { for (let code = 0; code < n ** m; code++) { const f = []; let x = code; for (let i = 0; i < m; i++) { f.push(x % n); x = Math.floor(x / n); } cb(f); } };
const countFunctions = (m, n, test) => { let c = 0; eachFunction(m, n, f => { if (test(f)) c++; }); return c; };
const eachRelation = (k, cb) => { for (let mask = 0; mask < 2 ** (k * k); mask++) cb((a, b) => (mask >>> (a * k + b)) & 1); };
const countRelations = (k, test) => { let c = 0; eachRelation(k, has => { if (test(has)) c++; }); return c; };
const trans = (has, k) => { for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (has(a, b)) for (let d = 0; d < k; d++) if (has(b, d) && !has(a, d)) return false; return true; };
const antisym = (has, k) => { for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (a !== b && has(a, b) && has(b, a)) return false; return true; };
const eachPartition = (k, cb) => { const lab = []; const go = (i, mx) => { if (i === k) { cb(lab.slice(), mx + 1); return; } for (let v = 0; v <= mx + 1; v++) { lab[i] = v; go(i + 1, Math.max(mx, v)); } }; go(0, -1); };
/** Every way to fill the 8 regions of three sets with N people; calls cb(regions) for those matching n(A), n(B), n(C). */
function eachThreeSet(N, a, b, c, cb) {
  const r = new Array(8).fill(0);  // o1 o2 o3 ab bc ca abc none
  const go = (i, left) => {
    if (i === 7) { r[7] = left; const A = r[0] + r[3] + r[5] + r[6], B = r[1] + r[3] + r[4] + r[6], C = r[2] + r[4] + r[5] + r[6]; if (A === a && B === b && C === c) cb(r); return; }
    for (let v = 0; v <= left; v++) { r[i] = v; go(i + 1, left - v); }
  };
  go(0, N);
}
const frac = x => { for (let q = 1; q <= 12; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < 1e-9) return q === 1 ? String(p) : `${p}/${q}`; } return String(x); };
Object.assign(solve, {
  relKind: c => { const k = c.A.length, idx = v => c.A.indexOf(v), has = (a, b) => c.R.some(([x, y]) => idx(x) === a && idx(y) === b) ? 1 : 0;
    const R = refl(has, k), S = symm(has, k), T = trans(has, k);
    return R && S && T ? 'Equivalence relation' : [R && 'reflexive', S && 'symmetric', T && 'transitive'].filter(Boolean).join(' and ').replace(/^./, x => x.toUpperCase()) + (R + S + T === 0 ? 'None of the three' : ' only'); },
  minOverlapTwo: c => { for (let x = 0; x <= Math.min(c.a, c.b); x++) if (c.a + c.b - x <= c.N) return x; return NaN; },
  minTriple: c => { let best = Infinity; eachThreeSet(c.N, c.a, c.b, c.c, r => { best = Math.min(best, r[6]); }); return best * (c.unit ?? 1); },
  maxNone: c => { let best = -1; eachThreeSet(c.N, c.a, c.b, c.c, r => { best = Math.max(best, r[7]); }); return best * (c.unit ?? 1); },
  noConsecutive: c => subsetsOf(c.n).filter(m => !(m & (m >> 1))).length,
  sumDivisible: c => subsetsOf(c.n).filter(m => bitsum(m, c.n) % c.k === 0).length,
  sumEquals: c => subsetsOf(c.n).filter(m => bitsum(m, c.n) === c.s).length,
  oddSubsets: c => subsetsOf(c.n).filter(m => popcount(m) % 2 === 1).length,
  pairsOverlapK: c => { let k = 0; for (const X of subsetsOf(c.n)) for (const Y of subsetsOf(c.n)) if (popcount(X & Y) === c.k) k++; return k; },
  pairsCoverOverlap: c => { let k = 0; const all = 2 ** c.n - 1; for (const X of subsetsOf(c.n)) for (const Y of subsetsOf(c.n)) if ((X | Y) === all && popcount(X & Y) === c.k) k++; return k; },
  chainsSize: c => { let k = 0; for (const X of subsetsOf(c.n)) for (const Y of subsetsOf(c.n)) if ((X & Y) === X && popcount(Y) === c.k) k++; return k; },
  transClosure: c => { const S = new Set(c.pairs.map(p => p.join(','))); let grew = true;
    while (grew) { grew = false; for (const p of [...S]) for (const q of [...S]) { const [a, b] = p.split(','), [b2, d] = q.split(','); if (b === b2 && !S.has(a + ',' + d)) { S.add(a + ',' + d); grew = true; } } } return S.size; },
  transitiveRel: c => countRelations(c.m, has => trans(has, c.m)),
  symTrans: c => countRelations(c.m, has => symm(has, c.m) && trans(has, c.m)),
  reflTrans: c => countRelations(c.m, has => refl(has, c.m) && trans(has, c.m)),
  antisymmetric: c => countRelations(c.m, has => antisym(has, c.m)),
  symAntisym: c => countRelations(c.m, has => symm(has, c.m) && antisym(has, c.m)),
  reflAntisym: c => countRelations(c.m, has => refl(has, c.m) && antisym(has, c.m)),
  eqWithPair: c => { let k = 0; eachPartition(c.m, lab => { if (lab[0] === lab[1]) k++; }); return k; },
  eqClasses: c => { let k = 0; eachPartition(c.m, (lab, cls) => { if (cls === c.k) k++; }); return k; },
  eqApart: c => { let k = 0; eachPartition(c.m, lab => { if (lab[0] !== lab[1]) k++; }); return k; },
  derangements: c => countFunctions(c.n, c.n, f => new Set(f).size === c.n && f.every((v, i) => v !== i)),
  involutions: c => countFunctions(c.n, c.n, f => f.every((v, i) => f[v] === i)),
  idempotent: c => countFunctions(c.n, c.n, f => f.every(v => f[v] === v)),
  orderThree: c => countFunctions(c.n, c.n, f => f.every((v, i) => f[f[v]] === i)),
  increasingFns: c => countFunctions(c.m, c.n, f => f.every((v, i) => i === 0 || v > f[i - 1])),
  nonDecreasingFns: c => countFunctions(c.m, c.n, f => f.every((v, i) => i === 0 || v >= f[i - 1])),
  ontoFixed: c => countFunctions(c.m, c.n, f => f[0] === 0 && new Set(f).size === c.n),
  injNoFixed: c => countFunctions(c.m, c.n, f => new Set(f).size === c.m && f.every((v, i) => v !== i)),
  geqIndex: c => countFunctions(c.n, c.n, f => f.every((v, i) => v >= i)),
  cubicDomain: c => ints(-60, 60, x => (x - c.p) * (x - c.q) * (x - c.r) * c.s >= 0 && x >= c.lo && x <= c.hi),
  floorSum: c => upto(1, c.N).filter(n => Math.floor(n / c.p) + Math.floor(n / c.q) === Math.floor(n * (c.p + c.q) / (c.p * c.q))).length,
  sqrtDivides: c => upto(1, c.N).filter(n => n % Math.floor(Math.sqrt(n + 1e-9)) === 0).length,
  rangeQuadInt: c => new Set(upto(c.lo, c.hi).map(x => x * x + c.b * x + c.c)).size,
  iterateMobius: c => { let x = c.x; for (let i = 0; i < c.n; i++) x = (c.a * x + c.b) / (c.c * x + c.d); return frac(x); },
  fixedPoints: c => upto(-50, 50).filter(x => c.a * x * x + c.b * x + c.c === x).length,
  composeEqual: c => upto(-50, 50).filter(x => (c.a * (c.c * x + c.d) + c.b) === (c.c * (c.a * x + c.b) + c.d)).length,
});

// ---- past-JEE twins (questions.pyq.json) ----
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const pow2 = n => '2' + String(n).split('').map(d => SUP[d]).join('');
const fact = n => (n <= 1 ? 1 : n * fact(n - 1));
Object.assign(solve, {
  // A = {x ∈ Z : base^((x − p)(x² − s·x + t)) = 1}, B = {x ∈ Z : lo < m·x + k < hi}; number of subsets of A × B
  expRootsProduct: c => { const A = ints(-100, 100, x => (x - c.p) * (x * x - c.s * x + c.t) === 0), B = ints(-100, 100, x => c.lo < c.m * x + c.k && c.m * x + c.k < c.hi); return pow2(A * B); },
  // α = one-one functions X → Y, β = onto functions Y → X, |X| = m, |Y| = n; (β − α) / m!
  surjMinusInj: c => (countFunctions(c.n, c.m, f => new Set(f).size === c.m) - countFunctions(c.m, c.n, f => new Set(f).size === c.m)) / fact(c.m),
  // pairs (x, y) in A × A, A = {lo..hi}, with x·b = a·y, i.e. related to (a, b) by (p, q) ~ (r, s) iff ps = qr
  ratioPairs: c => upto(c.lo, c.hi).flatMap(x => upto(c.lo, c.hi).map(y => [x, y])).filter(([x, y]) => x * c.b === y * c.a).length,
  // numbers 1..N divisible by none of p, q, r
  noneOfThree: c => upto(1, c.N).filter(x => x % c.p && x % c.q && x % c.r).length,
  // f(x) + a·f(1/x) = k·x; number of real x with f(x) = f(−x), found by sign changes of f(x) − f(−x) on a fine grid
  recipFuncEqSym: c => { const f = x => { const y = 1 / x, det = 1 - c.a * c.a; return (c.k * x - c.a * c.k * y) / det; };
    const g = x => f(x) - f(-x); let roots = 0; const h = 1e-3;
    for (let x = -20; x < 20; x += h) { const x2 = x + h; if (x <= 0 && x2 >= 0) continue; const a = g(x), b = g(x2); if (a === 0 || a * b < 0) roots++; }
    return ['Empty', 'Exactly one element', 'Exactly two elements', 'More than two elements'][Math.min(roots, 3)]; },
});
