// Lessons and formula sheets: loading, compiling and checking. Used by check-lessons.mjs and db/seed.mjs.
// A lesson teaches one step (sub-topic x level): intro, sections with diagrams, worked examples with steps,
// key notes, applications and common mistakes. The app reads it aloud like a teacher (browser speech).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { solve, norm } from './solvers.mjs';

export function loadLessons(dir) {
  const ld = join(dir, 'lessons');
  if (!existsSync(ld)) return [];
  return readdirSync(ld).filter(f => f.endsWith('.json')).sort()
    .flatMap(f => JSON.parse(readFileSync(join(ld, f), 'utf8')).map(l => ({ ...l, _file: f })));
}
export function loadFormulas(dir) {
  const f = join(dir, 'formulas.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
}

// ---- helpers available to worked-example checks ({ kind: 'compute', expr, expect }) ----
const uniq = xs => [...new Set(xs.map(x => JSON.stringify(x)))].map(x => JSON.parse(x));
const has = (S, x) => S.some(y => JSON.stringify(y) === JSON.stringify(x));
export const H = {
  range: (a, b) => { const o = []; for (let x = a; x <= b; x++) o.push(x); return o; },
  union: (...S) => uniq(S.flat()),
  inter: (A, ...S) => uniq(A.filter(x => S.every(B => has(B, x)))),
  diff: (A, B) => uniq(A.filter(x => !has(B, x))),
  sym: (A, B) => uniq([...A.filter(x => !has(B, x)), ...B.filter(x => !has(A, x))]),
  cart: (A, B) => A.flatMap(a => B.map(b => [a, b])),
  power: A => { const o = []; for (let m = 0; m < 2 ** A.length; m++) o.push(A.filter((_, i) => (m >> i) & 1)); return o; },
  n: S => uniq(S).length,
  subset: (A, B) => A.every(x => has(B, x)),
  isReflexive: (A, R) => A.every(a => has(R, [a, a])),
  isSymmetric: (R) => R.every(([a, b]) => has(R, [b, a])),
  isTransitive: (R) => R.every(([a, b]) => R.filter(([c]) => c === b).every(([, d]) => has(R, [a, d]))),
  isAntisymmetric: (R) => R.every(([a, b]) => a === b || !has(R, [b, a])),
  isFunction: (A, f) => A.every(a => f.filter(([x]) => x === a).length === 1),
  isOneOne: (f) => new Set(f.map(([, y]) => JSON.stringify(y))).size === f.length,
  isOnto: (B, f) => B.every(b => f.some(([, y]) => y === b)),
  image: (f, x) => f.find(([a]) => a === x)?.[1],
  count: (xs, t) => xs.filter(t).length,
  fact: k => (k <= 1 ? 1 : k * H.fact(k - 1)),
  C: (a, b) => (b < 0 || b > a ? 0 : H.fact(a) / (H.fact(b) * H.fact(a - b))),
  fmt: xs => (xs.length ? '{' + [...xs].sort((a, b) => a - b).join(', ') + '}' : '∅'),
  solve,
};
export function evalCheck(c) {
  if (c.kind === 'compute') return new Function(...Object.keys(H), `return (${c.expr});`)(...Object.values(H));
  const f = solve[c.kind];
  if (!f) throw new Error(`no solver for kind ${c.kind}`);
  return f(c);
}

// ---- diagrams ----
const DIAGRAMS = new Set(['venn1', 'venn2', 'venn3', 'mapping', 'numberLine', 'grid', 'plot', 'nested', 'flow', 'table', 'arrow']);
/** Expands plot expressions into points so the app never evaluates code. */
export function compileDiagram(d) {
  if (d.type !== 'plot') return d;
  const [x0, x1] = d.x, out = { ...d, curves: [] };
  for (const c of d.fns) {
    const f = new Function('x', `return (${c.expr});`), pts = [];
    const a = c.from ?? x0, b = c.to ?? x1, N = 120;
    for (let k = 0; k <= N; k++) { const x = a + ((b - a) * k) / N, y = f(x); pts.push(Number.isFinite(y) ? [+x.toFixed(3), +y.toFixed(3)] : null); }
    out.curves.push({ label: c.label, pts, color: c.color, dots: c.dots });
  }
  delete out.fns;
  return out;
}
export function compileLesson(l) {
  const { _file, ...rest } = l;
  const cd = x => (x.diagram ? { ...x, diagram: compileDiagram(x.diagram) } : x);
  return { ...rest, sections: rest.sections.map(cd), examples: rest.examples.map(e => { const { check, ...e2 } = cd(e); return e2; }) };
}

// ---- checks ----
export function checkLessons(pack, lessons, formulas) {
  const errors = [], subs = Object.fromEntries(pack.subTopics.map(s => [s.id, s])), top = pack.levels.length;
  const seen = new Set();
  const str = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;
  const badText = v => /NaN|undefined|\[object|TODO/.test(JSON.stringify(v));
  const diag = (d, e) => {
    if (!DIAGRAMS.has(d.type)) return e(`unknown diagram type ${d.type}`);
    if (!str(d.caption, 8)) e(`diagram ${d.type} needs a caption (it is also read aloud)`);
    try { const c = compileDiagram(d); if (c.curves && c.curves.some(k => k.pts.filter(Boolean).length < 10)) e('plot has too few points'); }
    catch (err) { e(`plot failed: ${err.message}`); }
    if (d.type === 'mapping') { const n = d.from.items.length, m = d.to.items.length;
      if (d.arrows.some(([a, b]) => !(a >= 0 && a < n && b >= 0 && b < m))) e('mapping arrow out of range'); }
  };
  for (const l of lessons) {
    const e = m => errors.push(`${l._file} ${l.subTopicId}/${l.level}: ${m}`);
    const s = subs[l.subTopicId];
    if (!s) { e('unknown sub-topic'); continue; }
    if (!(l.level >= s.minLevel && l.level <= (s.maxLevel ?? top))) e(`level outside ${s.minLevel}-${s.maxLevel ?? top}`);
    const key = `${l.subTopicId}/${l.level}`;
    if (seen.has(key)) e('duplicate lesson'); seen.add(key);
    if (!str(l.title, 4) || !str(l.intro, 60)) e('title and an intro of at least 60 characters are needed');
    if (!Array.isArray(l.sections) || l.sections.length < 2) e('at least 2 sections');
    for (const x of l.sections ?? []) { if (!str(x.heading) || !Array.isArray(x.body) || !x.body.every(p => str(p, 20))) e(`section "${x.heading}" needs a heading and paragraphs`); if (x.diagram) diag(x.diagram, e); }
    if (!(l.sections ?? []).some(x => x.diagram) && !(l.examples ?? []).some(x => x.diagram)) e('at least one diagram');
    if (!Array.isArray(l.examples) || l.examples.length < 2) e('at least 2 worked examples');
    for (const [k, x] of (l.examples ?? []).entries()) {
      if (!str(x.problem, 10) || !Array.isArray(x.steps) || x.steps.length < 2 || !str(x.answer)) e(`example ${k + 1} needs a problem, 2+ steps and an answer`);
      if (x.diagram) diag(x.diagram, e);
      if (x.check) { let got; try { got = evalCheck(x.check); } catch (err) { e(`example ${k + 1} check failed: ${err.message}`); continue; }
        const want = x.check.expect ?? x.answer;
        if (norm(JSON.stringify(got)) !== norm(JSON.stringify(want)) && norm(String(got)) !== norm(String(want)))
          e(`example ${k + 1}: computed ${JSON.stringify(got)} but the lesson says ${JSON.stringify(want)}`);
        else if (x.check.expect !== undefined && !x.check.silent && !norm(x.answer).includes(norm(String(x.check.expect)))) e(`example ${k + 1}: answer text does not show ${x.check.expect}`); }
    }
    if (!Array.isArray(l.keyNotes) || l.keyNotes.length < 3) e('at least 3 key notes');
    if (!Array.isArray(l.applications) || l.applications.length < 1 || !l.applications.every(a => str(a.title) && str(a.text, 20))) e('at least 1 application with a title and text');
    if (l.mistakes && !l.mistakes.every(m => str(m, 10))) e('empty common mistake');
    if (badText({ ...l, examples: (l.examples ?? []).map(({ check, ...x }) => x) })) e('NaN/undefined/TODO in text');
  }
  // every step a student can be planned on has a lesson
  for (const s of pack.subTopics) for (let L = s.minLevel; L <= (s.maxLevel ?? top); L++)
    if (!seen.has(`${s.id}/${L}`)) errors.push(`missing lesson ${s.id}/${L}`);
  const fs = new Set();
  for (const f of formulas) {
    const e = m => errors.push(`formulas ${f.subTopicId}: ${m}`);
    if (!subs[f.subTopicId]) e('unknown sub-topic'); fs.add(f.subTopicId);
    if (!Array.isArray(f.groups) || !f.groups.length || !f.groups.every(g => str(g.heading) && g.items.length && g.items.every(i => str(i.f)))) e('needs groups with formulas');
  }
  for (const s of pack.subTopics) if (!fs.has(s.id)) errors.push(`missing formula sheet for ${s.id}`);
  return errors;
}
