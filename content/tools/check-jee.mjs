// All past JEE questions (all subjects): checks the syllabus map and the question index, writes the backtrack report.
// Usage: node content/tools/check-jee.mjs [jeeDir]   (exit code 1 on any failure)
//
// jee/ncert.json      NCERT Class 9-12 chapters.
// jee/syllabus.json   every JEE Main unit -> NCERT chapters, Class 6-8 foundation topics, prerequisite units.
// jee/pyq/main/<subject>/<chapter>.tsv   JEE Main and AIEEE questions, one per line:
//                     date (YYYY-MM-DD, or YYYY for offline papers) \t shift (morning|evening|offline, or online when the shift is not known) \t type (mcq|num) \t summary in our words
// jee/pyq/adv/<year>-p<paper>.tsv        JEE Advanced questions, one per line:
//                     subject \t question number \t type (single|multi|num|match|para|int) \t unit id \t topic in our words
// Lines starting with # are comments (source link, date read). '# gap: before YYYY-MM-DD ...' marks a list we could not read to the end;
// gaps are listed in the report so they get filled.
// Writes jee/backtrack.md: each unit traced back to Class 6, and past-question counts per unit (for study-plan weights).
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? new URL('../jee/', import.meta.url).pathname;
const { chapters } = JSON.parse(readFileSync(join(dir, 'ncert.json'), 'utf8'));
const { units } = JSON.parse(readFileSync(join(dir, 'syllabus.json'), 'utf8'));
const unit = Object.fromEntries(units.map(u => [u.id, u]));
const errors = [];
const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry'];

// ---- syllabus ----
const slugUnit = {};
for (const u of units) {
  const e = m => errors.push(`unit ${u.id}: ${m}`);
  if (!SUBJECTS.includes(u.subject)) e(`unknown subject ${u.subject}`);
  u.ncert.forEach(c => chapters[c] || e(`unknown NCERT chapter ${c}`));
  u.prerequisites.forEach(p => unit[p] || e(`unknown prerequisite ${p}`));
  u.foundation.forEach(f => /^Class [678]: /.test(f) || e(`foundation topic must start "Class 6|7|8: " (${f})`));
  for (const s of u.examsideSlugs) slugUnit[`${u.subject}/${s}`] = slugUnit[`${u.subject}/${s}`] ?? u.id;
}
const order = [], state = {};
const visit = (id, path) => {
  if (state[id] === 2) return; if (state[id] === 1) { errors.push(`prerequisite cycle: ${[...path, id].join(' → ')}`); return; }
  state[id] = 1; unit[id].prerequisites.forEach(p => unit[p] && visit(p, [...path, id])); state[id] = 2; order.push(id);
};
units.forEach(u => visit(u.id, []));
const ancestors = id => { const s = new Set(); const go = x => unit[x].prerequisites.forEach(p => { if (unit[p] && !s.has(p)) { s.add(p); go(p); } }); go(id); return s; };

// ---- questions ----
const tsv = f => readFileSync(f, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('\t'));
const qs = [], gaps = [];
const mainDir = join(dir, 'pyq/main');
for (const subjDir of existsSync(mainDir) ? readdirSync(mainDir) : []) {
  const subject = SUBJECTS.find(s => s.toLowerCase() === subjDir);
  if (!subject) { errors.push(`pyq/main/${subjDir}: unknown subject folder`); continue; }
  for (const f of readdirSync(join(mainDir, subjDir)).filter(f => f.endsWith('.tsv'))) {
    const slug = f.replace(/\.tsv$/, ''), unitId = slugUnit[`${subject}/${slug}`];
    if (!unitId) errors.push(`pyq/main/${subjDir}/${f}: chapter not mapped to a unit in syllabus.json`);
    const g = readFileSync(join(mainDir, subjDir, f), 'utf8').match(/^# gap: before (\d{4}-\d{2}-\d{2})/m);
    if (g) gaps.push({ subject, chapter: slug, unit: unitId, before: g[1] });
    tsv(join(mainDir, subjDir, f)).forEach((r, k) => {
      const e = m => errors.push(`pyq/main/${subjDir}/${f} line ${k + 1}: ${m}`);
      const [date, shift, type, summary] = r;
      if (r.length !== 4) return e(`needs 4 tab-separated fields, has ${r.length}`);
      if (!/^\d{4}(-\d{2}-\d{2})?$/.test(date)) e(`bad date ${date}`);
      if (!['morning', 'evening', 'offline', 'online'].includes(shift)) e(`bad shift ${shift}`);
      if (!['mcq', 'num'].includes(type)) e(`bad type ${type}`);
      if (!summary || summary.length < 8) e('summary too short');
      const year = +date.slice(0, 4);
      qs.push({ exam: year <= 2012 ? 'AIEEE' : 'JEE Main', year, date, shift, type, subject, unit: unitId, summary, file: `main/${subjDir}/${f}` });
    });
  }
}
const advDir = join(dir, 'pyq/adv');
for (const f of existsSync(advDir) ? readdirSync(advDir).filter(f => f.endsWith('.tsv')) : []) {
  const m = f.match(/^(\d{4})-p([12])\.tsv$/);
  if (!m) { errors.push(`pyq/adv/${f}: name must be YYYY-pN.tsv`); continue; }
  const seen = new Set();
  tsv(join(advDir, f)).forEach((r, k) => {
    const e = x => errors.push(`pyq/adv/${f} line ${k + 1}: ${x}`);
    const [subject, qno, type, unitId, topic] = r;
    if (r.length !== 5) return e(`needs 5 tab-separated fields, has ${r.length}`);
    if (!SUBJECTS.includes(subject)) e(`unknown subject ${subject}`);
    if (!/^\d+$/.test(qno)) e(`bad question number ${qno}`);
    if (seen.has(subject + qno)) e(`duplicate ${subject} Q${qno}`); seen.add(subject + qno);
    if (!['single', 'multi', 'num', 'int', 'match', 'para'].includes(type)) e(`bad type ${type}`);
    if (!unit[unitId]) e(`unknown unit ${unitId}`); else if (unit[unitId].subject !== subject) e(`unit ${unitId} is not ${subject}`);
    qs.push({ exam: 'JEE Advanced', year: +m[1], paper: +m[2], qno: +qno, type, subject, unit: unitId, summary: topic, file: `adv/${f}` });
  });
}

// ---- report ----
const count = (u, exam) => qs.filter(q => q.unit === u && (!exam || (exam === 'adv' ? q.exam === 'JEE Advanced' : q.exam !== 'JEE Advanced'))).length;
const years = u => { const y = qs.filter(q => q.unit === u).map(q => q.year); return y.length ? `${Math.min(...y)}-${Math.max(...y)}` : ''; };
const L = ['# All past JEE questions: backtrack to Class 6', '', 'Generated by `content/tools/check-jee.mjs`. Do not edit by hand.', '',
  `${qs.length} past questions indexed: ${qs.filter(q => q.exam !== 'JEE Advanced').length} JEE Main and AIEEE, ${qs.filter(q => q.exam === 'JEE Advanced').length} JEE Advanced. ${units.length} syllabus units.`, ''];
for (const s of SUBJECTS) {
  const total = qs.filter(q => q.subject === s).length || 1;
  L.push(`## ${s}`, '', '| Unit | JEE Main + AIEEE | JEE Advanced | Share of subject | Years |', '|---|---|---|---|---|');
  for (const u of units.filter(u => u.subject === s)) L.push(`| ${u.name} | ${count(u.id, 'main')} | ${count(u.id, 'adv')} | ${Math.round(100 * count(u.id) / total)}% | ${years(u.id)} |`);
  L.push('');
}
if (gaps.length) {
  L.push('## Gaps still to fill', '', 'These chapter lists were cut off; older questions are missing until they are read from the year-wise papers.', '', '| Subject | Chapter | Missing before |', '|---|---|---|');
  gaps.forEach(g => L.push(`| ${g.subject} | ${g.chapter} | ${g.before} |`)); L.push('');
}
L.push('## Each unit, traced back to Class 6', '');
for (const id of order) {
  const u = unit[id], anc = [...ancestors(id)];
  L.push(`### ${u.subject}: ${u.name}`, '');
  if (anc.length) L.push(`- **Needs first**: ${order.filter(x => anc.includes(x)).map(x => unit[x].name).join(', ')}`);
  if (u.foundation.length) L.push(`- **Class 6-8**: ${u.foundation.map(f => f.replace(/^Class /, 'Cl ')).join('; ')}`);
  const byClass = {}; u.ncert.forEach(c => (byClass[chapters[c].class] ??= []).push(`${chapters[c].name} (${chapters[c].subject} ch ${chapters[c].chapter})`));
  for (const c of Object.keys(byClass).sort((a, b) => a - b)) L.push(`- **Class ${c}**: ${byClass[c].join('; ')}`);
  L.push(`- **Past questions**: ${count(id, 'main')} JEE Main/AIEEE, ${count(id, 'adv')} JEE Advanced${u.pack ? ` (step-by-step ladder: pack \`${u.pack}\`)` : ''}`);
  if (u.notes) L.push(`- *${u.notes}*`);
  L.push('');
}
writeFileSync(join(dir, 'backtrack.md'), L.join('\n'));

console.log(`${units.length} units, ${Object.keys(chapters).length} NCERT chapters, ${qs.length} past questions. Report: jee/backtrack.md`);
if (errors.length) { console.error(errors.slice(0, 50).join('\n')); console.error(`${errors.length} problems`); process.exit(1); }
console.log('All JEE checks passed.');
