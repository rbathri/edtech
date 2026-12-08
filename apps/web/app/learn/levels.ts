import { examOf } from '@edtech/engine';
import type { CurriculumPack } from '@edtech/engine';
import { db } from '@/lib/db';

/** Levels of a sub-topic that have a lesson, up to the student's exam level. */
export async function lessonLevels(subTopicId: string, pack: CurriculumPack, examId: string): Promise<number[]> {
  const top = examOf(pack, examId).targetLevel;
  const r = await db().query(`select level from lesson where sub_topic_id = $1 and level <= $2 order by level`, [subTopicId, Math.max(top, 1)]);
  return r.rows.map(x => x.level as number);
}
