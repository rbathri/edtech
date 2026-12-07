// Turns a curriculum pack folder into SQL that loads it into Postgres.
// Usage: node db/seed.mjs content/packs/maths-srf > /tmp/seed.sql && psql "$DATABASE_URL" -f /tmp/seed.sql
// Re-running is safe: it replaces the pack and its questions in one transaction.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'content/packs/maths-srf';
const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
const notes = JSON.parse(readFileSync(join(dir, 'notes.json'), 'utf8'));
const items = readdirSync(dir).filter(f => /^questions.*\.json$/.test(f)).flatMap(f => JSON.parse(readFileSync(join(dir, f), 'utf8')));

const q = v => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const j = v => `${q(JSON.stringify(v))}::jsonb`;
const arr = xs => `array[${xs.map(q).join(', ')}]::text[]`;
const sid = id => `${pack.id}.${id}`; // sub-topic ids are global in the database
const out = ['begin;'];

out.push(`delete from item where sub_topic_id in (select id from sub_topic where pack_id = ${q(pack.id)});`);
out.push(`delete from exam_weight where sub_topic_id in (select id from sub_topic where pack_id = ${q(pack.id)});`);
out.push(`delete from curriculum_pack where id = ${q(pack.id)};`);
out.push(`insert into curriculum_pack (id, version, subject, unit, syllabus_refs, class_start_level, published_at) values (${q(pack.id)}, ${q(pack.version)}, ${q(pack.subject)}, ${q(pack.unit)}, ${arr(pack.syllabusRefs ?? [])}, ${j(pack.classStartLevel ?? {})}, now());`);
for (const l of pack.levels) out.push(`insert into level (pack_id, level, label, short, hours_factor) values (${q(pack.id)}, ${l.level}, ${q(l.label)}, ${q(l.short)}, ${l.hoursFactor ?? 1});`);
for (const s of pack.subTopics) out.push(`insert into sub_topic (id, pack_id, name, min_level, max_level, hours_per_level) values (${q(sid(s.id))}, ${q(pack.id)}, ${q(s.name)}, ${s.minLevel}, ${s.maxLevel ?? 'null'}, ${s.hoursPerLevel});`);
for (const s of pack.subTopics) for (const p of s.prerequisites) out.push(`insert into prerequisite (sub_topic_id, requires_id) values (${q(sid(s.id))}, ${q(sid(p))});`);
for (const e of pack.exams) {
  out.push(`insert into exam (id, name) values (${q(e.id)}, ${q(e.name)}) on conflict (id) do update set name = excluded.name;`);
  out.push(`insert into exam_blueprint (exam_id, pack_id, target_level, unit_marks) values (${q(e.id)}, ${q(pack.id)}, ${e.targetLevel}, ${e.unitMarks ?? 'null'});`);
  for (const [s, w] of Object.entries(e.weights)) out.push(`insert into exam_weight (exam_id, sub_topic_id, weight) values (${q(e.id)}, ${q(sid(s))}, ${w});`);
}
for (const n of notes) out.push(`insert into note (sub_topic_id, level, title, points, example) values (${q(sid(n.subTopicId))}, ${n.level}, ${q(n.title)}, ${j(n.points)}, ${q(n.example)});`);
for (const i of items) out.push(`insert into item (id, sub_topic_id, a, b, c, stem, options, answer_index, solution, tags, status, source, check_spec) values (${q(i.id)}, ${q(sid(i.subTopicId))}, ${i.a}, ${i.b}, ${i.c}, ${q(i.stem)}, ${j(i.options)}, ${i.answerIndex}, ${q(i.solution)}, ${arr(i.tags ?? [])}, ${q(i.status)}, ${q(i.source)}, ${i.check ? j(i.check) : 'null'});`);
out.push('commit;');
console.log(out.join('\n'));
console.error(`pack ${pack.id} v${pack.version}: ${pack.levels.length} levels, ${pack.subTopics.length} sub-topics, ${pack.exams.length} exams, ${notes.length} notes, ${items.length} questions`);
