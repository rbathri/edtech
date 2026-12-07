// Team view: pilot metrics and question review. Admins are the phone numbers in ADMIN_PHONES.
import type { Db } from './db';
import { normalizePhone } from './otp';
import { clearPackCache } from './curriculum';

export function adminPhones(): Set<string> {
  return new Set((process.env.ADMIN_PHONES ?? '').split(',').map(p => normalizePhone(p.trim())).filter((p): p is string => !!p));
}

export async function isAdmin(q: Db, userId: string): Promise<boolean> {
  const admins = adminPhones();
  if (!admins.size) return false;
  const r = await q.query<{ phone: string }>(`select phone from app_user where id = $1`, [userId]);
  return !!r.rows[0] && admins.has(r.rows[0].phone);
}

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
export const BANDS = [['Class 6-8', ['Class 6', 'Class 7', 'Class 8']], ['Class 9-10', ['Class 9', 'Class 10']], ['Class 11-12', ['Class 11', 'Class 12', 'Dropper']]] as const;

export interface Metric { label: string; value: number | null; detail: string; target: number; unit: '%' }

/** The pilot metrics from the plan, each as a percentage with its target. Admin phones are left out. */
export async function pilotMetrics(q: Db) {
  const admins = [...adminPhones()];
  const S = `select u.id from app_user u where u.role = 'student' and not (u.phone = any($1::text[]))`;
  const one = async (sql: string) => Number((await q.query(sql, [admins])).rows[0].n);
  const loggedIn = await one(`select count(*) n from (${S}) s`);
  const signedUp = await one(`select count(*) n from student_profile p where p.user_id in (${S})`);
  const started = await one(`select count(distinct student_id) n from test_session where kind = 'diagnostic' and student_id in (${S})`);
  const finished = await one(`select count(distinct student_id) n from test_session where kind = 'diagnostic' and finished_at is not null and student_id in (${S})`);
  const agreed = await one(`select count(distinct student_id) n from swot_snapshot where locked_at is not null and student_id in (${S})`);
  const rated = await one(`select count(distinct student_id) n from swot_snapshot where accuracy_rating is not null and student_id in (${S})`);
  const ratedHigh = await one(`select count(distinct student_id) n from swot_snapshot where accuracy_rating >= 4 and student_id in (${S})`);
  const contentRaters = await one(`select count(*) n from (select student_id, avg(rating) a from step_rating where student_id in (${S}) group by student_id) x`);
  const contentHigh = await one(`select count(*) n from (select student_id, avg(rating) a from step_rating where student_id in (${S}) group by student_id) x where a >= 4`);
  const servedItems = await one(`select count(distinct item_id) n from response where student_id in (${S})`);
  const flaggedItems = await one(`select count(distinct item_id) n from item_review where verdict = 'student_flag' and reviewer in (${S})`);
  const bands = [];
  for (const [label, classes] of BANDS) {
    const r = await q.query(
      `select count(*) n, count(*) filter (where exists (select 1 from gate_pass g where g.student_id = p.user_id)) g
       from student_profile p where p.class = any($2::text[]) and p.user_id in (${S})`, [admins, classes]);
    bands.push({ label, students: Number(r.rows[0].n), passed: Number(r.rows[0].g) });
  }
  const jee = await q.query(
    `select count(*) n, count(*) filter (where exists (select 1 from test_session t where t.student_id = p.user_id and t.purpose = 'final_mock' and t.finished_at is not null)) f
     from student_profile p where p.exam_id in ('jm', 'ja') and p.class in ('Class 11', 'Class 12', 'Dropper') and p.user_id in (${S})`, [admins]);
  const jeeN = Number(jee.rows[0].n), jeeF = Number(jee.rows[0].f);
  const metrics: Metric[] = [
    { label: 'Sign-up completed', value: pct(signedUp, loggedIn), detail: `${signedUp} of ${loggedIn} who logged in`, target: 80, unit: '%' },
    { label: 'Started the assessment', value: pct(started, signedUp), detail: `${started} of ${signedUp} signed up`, target: 85, unit: '%' },
    { label: 'Finished the assessment', value: pct(finished, signedUp), detail: `${finished} of ${signedUp} signed up`, target: 75, unit: '%' },
    { label: 'Reviewed and agreed the SWOT', value: pct(agreed, finished), detail: `${agreed} of ${finished} who finished`, target: 70, unit: '%' },
    { label: 'SWOT rated accurate (4 or 5)', value: pct(ratedHigh, rated), detail: `${ratedHigh} of ${rated} who rated`, target: 70, unit: '%' },
    { label: 'Content rated 4 or 5', value: pct(contentHigh, contentRaters), detail: `${contentHigh} of ${contentRaters} who rated a step`, target: 75, unit: '%' },
    { label: 'Questions flagged by students', value: servedItems ? Math.round((1000 * flaggedItems) / servedItems) / 10 : null, detail: `${flaggedItems} of ${servedItems} questions served (lower is better, target under 2%)`, target: 2, unit: '%' },
    ...bands.map(b => ({ label: `Passed a gate, ${b.label}`, value: pct(b.passed, b.students), detail: `${b.passed} of ${b.students}`, target: 50, unit: '%' as const })),
    { label: 'Took the final JEE Main mock (Class 11-12, JEE target)', value: pct(jeeF, jeeN), detail: `${jeeF} of ${jeeN}`, target: 30, unit: '%' },
  ];
  return { metrics, counts: { loggedIn, signedUp } };
}

export async function studentList(q: Db, limit = 200) {
  const r = await q.query(
    `select u.name, p.class, p.exam_id, to_char(u.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as joined,
       (select max(day) from study_log l where l.student_id = u.id)::text as last_study,
       exists (select 1 from test_session t where t.student_id = u.id and t.kind = 'diagnostic' and t.finished_at is not null) as diag,
       exists (select 1 from swot_snapshot s where s.student_id = u.id and s.locked_at is not null) as swot,
       (select count(*) from rung_done d where d.student_id = u.id)::int as steps,
       (select max(level) from gate_pass g where g.student_id = u.id) as gate
     from app_user u left join student_profile p on p.user_id = u.id
     where u.role = 'student' and not (u.phone = any($1::text[])) order by u.created_at desc limit $2`, [[...adminPhones()], limit]);
  return r.rows;
}

export interface ReviewItem { id: string; subTopic: string; level: number; stem: string; options: string[]; answerIndex: number; solution: string; status: string; flags: { reason: string; at: string }[]; served: number; pctCorrect: number | null }

/** Questions for review: flagged ones first, then by how often students get them wrong. */
export async function reviewQueue(q: Db, filter: { flagged?: boolean; sub?: string; level?: number }, limit = 50): Promise<ReviewItem[]> {
  const r = await q.query(
    `select i.id, s.name sub, i.b, i.stem, i.options, i.answer_index, i.solution, i.status,
       coalesce((select json_agg(json_build_object('reason', f.notes, 'at', to_char(f.created_at, 'YYYY-MM-DD')) order by f.created_at)
                 from item_review f where f.item_id = i.id and f.verdict = 'student_flag' and f.resolved_at is null), '[]') flags,
       (select count(*) from response r where r.item_id = i.id)::int served,
       (select round(100.0 * avg(r.correct::int)) from response r where r.item_id = i.id)::int pct
     from item i join sub_topic s on s.id = i.sub_topic_id
     where ($1::boolean is not true or exists (select 1 from item_review f where f.item_id = i.id and f.verdict = 'student_flag' and f.resolved_at is null))
       and ($2::text is null or i.sub_topic_id = $2) and ($3::int is null or round(i.b) = $3)
     order by (select count(*) from item_review f where f.item_id = i.id and f.verdict = 'student_flag' and f.resolved_at is null) desc,
              (select avg(r.correct::int) from response r where r.item_id = i.id) asc nulls last, i.id
     limit $4`, [filter.flagged ?? null, filter.sub ?? null, filter.level ?? null, limit]);
  return r.rows.map(x => ({ id: x.id, subTopic: x.sub, level: Math.round(Number(x.b)), stem: x.stem, options: x.options, answerIndex: x.answer_index,
    solution: x.solution, status: x.status, flags: x.flags, served: x.served, pctCorrect: x.pct }));
}

/** approve keeps it live and closes its flags; fix hides it until corrected; reject retires it. */
export async function reviewItem(q: Db, adminId: string, itemId: string, verdict: 'approve' | 'fix' | 'reject', notes?: string) {
  if (!['approve', 'fix', 'reject'].includes(verdict)) throw new Error('bad verdict');
  await q.query(`insert into item_review (item_id, reviewer, verdict, notes) values ($1, $2, $3, $4)`, [itemId, adminId, verdict, notes?.trim() || null]);
  if (verdict !== 'fix') await q.query(`update item_review set resolved_at = now() where item_id = $1 and verdict = 'student_flag' and resolved_at is null`, [itemId]);
  // fix: hidden from students until a corrected version is approved; reject: retired for good
  const status = { approve: 'approved', fix: 'in_review', reject: 'retired' }[verdict];
  await q.query(`update item set status = $2 where id = $1`, [itemId, status]);
  clearPackCache();
}
