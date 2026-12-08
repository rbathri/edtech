// Turns a curriculum pack folder into SQL that loads it into Postgres.
// Usage: node db/seed.mjs content/packs/maths-srf > /tmp/seed.sql && psql "$DATABASE_URL" -f /tmp/seed.sql
// Re-running is safe, also on a live database with students: everything is an upsert in one transaction.
// Questions are never deleted (answers point at them). A question that left the files is retired, and a question
// the team retired or sent back for a fix in review keeps that status.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadLessons, loadFormulas, compileLesson } from '../content/tools/lessons.mjs';

const dir = process.argv[2] ?? 'content/packs/maths-srf';
const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
const notes = JSON.parse(readFileSync(join(dir, 'notes.json'), 'utf8'));
const lessons = loadLessons(dir).map(compileLesson), formulas = loadFormulas(dir);
const items = readdirSync(dir).filter(f => /^questions.*\.json$/.test(f)).flatMap(f => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const tiers = pack.tiers ?? [];
/** A question's tier: set by hand on the item, else the first tier whose difficulty band holds it. */
const tierOf = i => i.tier ?? tiers.find(t => t.maxB != null && i.b < t.maxB)?.id ?? null;

const q = v => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const j = v => `${q(JSON.stringify(v))}::jsonb`;
const arr = xs => `array[${xs.map(q).join(', ')}]::text[]`;
const sid = id => `${pack.id}.${id}`; // sub-topic ids are global in the database
const P = q(pack.id), mine = `(select id from sub_topic where pack_id = ${P})`;
const out = ['begin;'];

out.push(`insert into curriculum_pack (id, version, subject, unit, syllabus_refs, class_start_level, tiers, published_at) values (${P}, ${q(pack.version)}, ${q(pack.subject)}, ${q(pack.unit)}, ${arr(pack.syllabusRefs ?? [])}, ${j(pack.classStartLevel ?? {})}, ${j(tiers)}, now())
  on conflict (id) do update set version = excluded.version, subject = excluded.subject, unit = excluded.unit, syllabus_refs = excluded.syllabus_refs, class_start_level = excluded.class_start_level, tiers = excluded.tiers, published_at = now();`);
out.push(`delete from level where pack_id = ${P} and level > ${pack.levels.length};`);
for (const l of pack.levels) out.push(`insert into level (pack_id, level, label, short, hours_factor) values (${P}, ${l.level}, ${q(l.label)}, ${q(l.short)}, ${l.hoursFactor ?? 1})
  on conflict (pack_id, level) do update set label = excluded.label, short = excluded.short, hours_factor = excluded.hours_factor;`);
for (const s of pack.subTopics) out.push(`insert into sub_topic (id, pack_id, name, min_level, max_level, hours_per_level) values (${q(sid(s.id))}, ${P}, ${q(s.name)}, ${s.minLevel}, ${s.maxLevel ?? 'null'}, ${s.hoursPerLevel})
  on conflict (id) do update set name = excluded.name, min_level = excluded.min_level, max_level = excluded.max_level, hours_per_level = excluded.hours_per_level;`);
out.push(`delete from prerequisite where sub_topic_id in ${mine};`);
for (const s of pack.subTopics) for (const p of s.prerequisites) out.push(`insert into prerequisite (sub_topic_id, requires_id) values (${q(sid(s.id))}, ${q(sid(p))});`);
out.push(`delete from exam_weight where sub_topic_id in ${mine};`);
for (const e of pack.exams) {
  out.push(`insert into exam (id, name) values (${q(e.id)}, ${q(e.name)}) on conflict (id) do update set name = excluded.name;`);
  out.push(`insert into exam_blueprint (exam_id, pack_id, target_level, unit_marks) values (${q(e.id)}, ${P}, ${e.targetLevel}, ${e.unitMarks ?? 'null'})
  on conflict (exam_id, pack_id) do update set target_level = excluded.target_level, unit_marks = excluded.unit_marks;`);
  for (const [s, w] of Object.entries(e.weights)) out.push(`insert into exam_weight (exam_id, sub_topic_id, weight) values (${q(e.id)}, ${q(sid(s))}, ${w});`);
}
out.push(`delete from note where sub_topic_id in ${mine};`);
for (const n of notes) out.push(`insert into note (sub_topic_id, level, title, points, example) values (${q(sid(n.subTopicId))}, ${n.level}, ${q(n.title)}, ${j(n.points)}, ${q(n.example)});`);
out.push(`delete from lesson where sub_topic_id in ${mine};`);
for (const l of lessons) out.push(`insert into lesson (sub_topic_id, level, title, content) values (${q(sid(l.subTopicId))}, ${l.level}, ${q(l.title)}, ${j(l)});`);
out.push(`delete from formula_sheet where sub_topic_id in ${mine};`);
for (const f of formulas) out.push(`insert into formula_sheet (sub_topic_id, title, content) values (${q(sid(f.subTopicId))}, ${q(f.title)}, ${j(f)});`);
for (const i of items) out.push(`insert into item (id, sub_topic_id, a, b, c, stem, options, answer_index, solution, tags, status, source, check_spec, tier) values (${q(i.id)}, ${q(sid(i.subTopicId))}, ${i.a}, ${i.b}, ${i.c}, ${q(i.stem)}, ${j(i.options)}, ${i.answerIndex}, ${q(i.solution)}, ${arr(i.tags ?? [])}, ${q(i.status)}, ${q(i.source)}, ${i.check ? j(i.check) : 'null'}, ${q(tierOf(i))})
  on conflict (id) do update set sub_topic_id = excluded.sub_topic_id, a = excluded.a, b = excluded.b, c = excluded.c, stem = excluded.stem, options = excluded.options, answer_index = excluded.answer_index, solution = excluded.solution, tags = excluded.tags, source = excluded.source, check_spec = excluded.check_spec, tier = excluded.tier,
  status = case when item.status in ('retired', 'in_review') then item.status else excluded.status end;`);
out.push(`update item set status = 'retired' where sub_topic_id in ${mine} and id <> all(${arr(items.map(i => i.id))});`);
out.push('commit;');
console.log(out.join('\n'));
const byTier = {}; items.forEach(i => (byTier[tierOf(i)] = (byTier[tierOf(i)] ?? 0) + 1));
console.error(`pack ${pack.id} v${pack.version}: ${pack.levels.length} levels, ${pack.subTopics.length} sub-topics, ${pack.exams.length} exams, ${notes.length} notes, ${lessons.length} lessons, ${formulas.length} formula sheets, ${items.length} questions (${Object.entries(byTier).map(([k, v]) => `${k} ${v}`).join(', ')})`);
