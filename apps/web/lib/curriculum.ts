import type { CurriculumPack, Item, Weight } from '@edtech/engine';
import type { Db } from './db';
import type { Lesson, FormulaSheet } from './lesson';

export const DEFAULT_PACK = 'maths-srf';
/** items: what the engine draws from (diagnostic, practice, tests, mocks). allItems adds the hand-set tiers (most challenging),
 *  which students only meet when they pick that tier. */
export interface LoadedPack { pack: CurriculumPack; items: Item[]; allItems: Item[]; notes: Note[] }
export interface Note { subTopicId: string; level: number; title: string; points: string[]; example: string | null }

let cache: { at: number; id: string; value: LoadedPack } | undefined;
const TTL_MS = 5 * 60_000;

/** Reads a curriculum pack and its approved questions from the database, in the engine's shape. */
export async function loadPack(q: Db, id = DEFAULT_PACK): Promise<LoadedPack> {
  if (cache && cache.id === id && Date.now() - cache.at < TTL_MS) return cache.value;
  const [p, lv, st, pre, ex, w, it, nt] = await Promise.all([
    q.query(`select id, version, subject, unit, class_start_level, tiers from curriculum_pack where id = $1`, [id]),
    q.query(`select level, label, short, hours_factor from level where pack_id = $1 order by level`, [id]),
    q.query(`select id, name, min_level, max_level, hours_per_level from sub_topic where pack_id = $1 order by id`, [id]),
    q.query(`select p.sub_topic_id, p.requires_id from prerequisite p join sub_topic s on s.id = p.sub_topic_id where s.pack_id = $1`, [id]),
    q.query(`select b.exam_id, e.name, b.target_level, b.unit_marks from exam_blueprint b join exam e on e.id = b.exam_id where b.pack_id = $1 order by b.target_level, e.name`, [id]),
    q.query(`select w.exam_id, w.sub_topic_id, w.weight from exam_weight w join sub_topic s on s.id = w.sub_topic_id where s.pack_id = $1`, [id]),
    q.query(`select i.id, i.sub_topic_id, i.a, i.b, i.c, i.stem, i.options, i.answer_index, i.solution, i.status, i.source, i.tags, i.tier
             from item i join sub_topic s on s.id = i.sub_topic_id where s.pack_id = $1 and i.status = 'approved'`, [id]),
    q.query(`select n.sub_topic_id, n.level, n.title, n.points, n.example from note n join sub_topic s on s.id = n.sub_topic_id where s.pack_id = $1`, [id]),
  ]);
  if (!p.rows[0]) throw new Error(`curriculum pack ${id} is not loaded. Run db/seed.mjs.`);
  const pr = p.rows[0];
  const pack: CurriculumPack = {
    id: pr.id, version: pr.version, subject: pr.subject, unit: pr.unit,
    classStartLevel: pr.class_start_level, tiers: pr.tiers ?? [],
    levels: lv.rows.map(r => ({ level: r.level, label: r.label, short: r.short, hoursFactor: Number(r.hours_factor) })),
    subTopics: st.rows.map(r => ({
      id: r.id, name: r.name, minLevel: r.min_level, maxLevel: r.max_level ?? undefined, hoursPerLevel: Number(r.hours_per_level),
      prerequisites: pre.rows.filter(x => x.sub_topic_id === r.id).map(x => x.requires_id),
    })),
    exams: ex.rows.map(r => ({
      id: r.exam_id, name: r.name, targetLevel: r.target_level, unitMarks: r.unit_marks ?? undefined,
      weights: Object.fromEntries(w.rows.filter(x => x.exam_id === r.exam_id).map(x => [x.sub_topic_id, x.weight as Weight])),
    })),
  };
  const allItems: Item[] = it.rows.map(r => ({
    id: r.id, subTopicId: r.sub_topic_id, a: Number(r.a), b: Number(r.b), c: Number(r.c), stem: r.stem, options: r.options,
    answerIndex: r.answer_index, solution: r.solution, status: r.status, source: r.source, tags: r.tags, tier: r.tier,
  }));
  const manual = new Set((pack.tiers ?? []).filter(t => t.maxB == null).map(t => t.id));
  const notes: Note[] = nt.rows.map(r => ({ subTopicId: r.sub_topic_id, level: r.level, title: r.title, points: r.points, example: r.example }));
  const value = { pack, items: allItems.filter(i => !manual.has(i.tier ?? '')), allItems, notes };
  cache = { at: Date.now(), id, value };
  return value;
}

export function clearPackCache() { cache = undefined; }

/** The lesson for a step: that level, else the nearest level below, else the lowest. */
export async function getLesson(q: Db, subTopicId: string, level: number): Promise<Lesson | null> {
  const r = await q.query(
    `select content from lesson where sub_topic_id = $1 order by (level <= $2) desc, case when level <= $2 then -level else level end limit 1`, [subTopicId, level]);
  return (r.rows[0]?.content as Lesson) ?? null;
}

/** Formula sheets for some sub-topics, in the order given. */
export async function formulaSheets(q: Db, subTopicIds: string[]): Promise<FormulaSheet[]> {
  const r = await q.query(`select sub_topic_id, content from formula_sheet where sub_topic_id = any($1::text[])`, [subTopicIds]);
  const by = new Map(r.rows.map(x => [x.sub_topic_id as string, { ...(x.content as FormulaSheet), subTopicId: x.sub_topic_id as string }]));
  return subTopicIds.flatMap(id => by.get(id) ?? []);
}
