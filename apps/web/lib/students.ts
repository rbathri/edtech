import type { Db } from './db';
import { normalizePhone } from './otp';
import { loadPack, DEFAULT_PACK } from './curriculum';

export interface ProfileInput {
  name: string; className: string; board?: string; city?: string; examId: string; examDate: string;
  weekdayHours: number; weekendHours: number; lang?: string;
  consentBy: 'self_adult' | 'parent'; parentName?: string; parentPhone?: string; whatsappOptIn?: boolean;
}
export interface Student {
  id: string; name: string; phone: string; className: string; board: string | null; city: string | null;
  examId: string; examDate: string; weekdayHours: number; weekendHours: number; packId: string; parentName: string | null;
}

export class ValidationError extends Error {
  constructor(public fields: Record<string, string>) { super('invalid input: ' + Object.keys(fields).join(', ')); }
}

const ADULT_CLASSES = new Set(['Graduate']);

export async function validateProfile(q: Db, input: ProfileInput, today = new Date()): Promise<Record<string, string>> {
  const { pack } = await loadPack(q, DEFAULT_PACK);
  const e: Record<string, string> = {};
  if (!input.name?.trim() || input.name.trim().length > 80) e.name = 'Enter your name.';
  if (!(input.className in pack.classStartLevel)) e.className = 'Choose your class.';
  if (!pack.exams.some(x => x.id === input.examId)) e.examId = 'Choose a target exam.';
  const d = new Date(input.examDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) e.examDate = 'Enter the exam date.';
  else if (d.getTime() - today.getTime() < 14 * 864e5) e.examDate = 'The exam date must be at least 2 weeks away.';
  else if (d.getTime() - today.getTime() > 4 * 366 * 864e5) e.examDate = 'The exam date must be within 4 years.';
  for (const k of ['weekdayHours', 'weekendHours'] as const) if (!(input[k] >= 0.25 && input[k] <= 12)) e[k] = 'Between 15 minutes and 12 hours.';
  if (input.consentBy !== 'self_adult' && input.consentBy !== 'parent') e.consentBy = 'Please confirm consent.';
  if (input.consentBy === 'self_adult' && !ADULT_CLASSES.has(input.className) && input.className !== 'Dropper') e.consentBy = 'Students in school need a parent or guardian to agree.';
  if (input.consentBy === 'parent') {
    if (!input.parentName?.trim()) e.parentName = "Enter your parent's or guardian's name.";
    if (!input.parentPhone || !normalizePhone(input.parentPhone)) e.parentPhone = "Enter your parent's 10-digit mobile number.";
  } else if (input.parentPhone && !normalizePhone(input.parentPhone)) e.parentPhone = 'Enter a 10-digit mobile number.';
  return e;
}

export async function saveProfile(q: Db, userId: string, input: ProfileInput, now = new Date()): Promise<void> {
  const errors = await validateProfile(q, input, now);
  if (Object.keys(errors).length) throw new ValidationError(errors);
  await q.query(`update app_user set name = $2, lang = coalesce($3, lang) where id = $1`, [userId, input.name.trim(), input.lang || null]);
  await q.query(
    `insert into student_profile (user_id, class, board, city, exam_id, exam_date, weekday_hours, weekend_hours, parent_name, consent_by, consent_at, pack_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     on conflict (user_id) do update set class = excluded.class, board = excluded.board, city = excluded.city, exam_id = excluded.exam_id,
       exam_date = excluded.exam_date, weekday_hours = excluded.weekday_hours, weekend_hours = excluded.weekend_hours,
       parent_name = excluded.parent_name, consent_by = excluded.consent_by, consent_at = excluded.consent_at, pack_id = excluded.pack_id`,
    [userId, input.className, input.board?.trim() || null, input.city?.trim() || null, input.examId, input.examDate,
     input.weekdayHours, input.weekendHours, input.parentName?.trim() || null, input.consentBy, now, DEFAULT_PACK]);
  const pp = input.parentPhone ? normalizePhone(input.parentPhone) : null;
  if (pp) {
    const parent = await q.query<{ id: string }>(
      `insert into app_user (role, name, phone) values ('parent', $1, $2)
       on conflict (phone) do update set name = case when app_user.role = 'parent' then excluded.name else app_user.name end returning id`,
      [input.parentName?.trim() || 'Parent', pp]);
    if (parent.rows[0].id !== userId) {
      await q.query(`delete from parent_link where student_id = $1`, [userId]);
      await q.query(`insert into parent_link (parent_id, student_id, whatsapp_opt_in) values ($1, $2, $3)`, [parent.rows[0].id, userId, !!input.whatsappOptIn]);
    }
  }
}

export async function getStudent(q: Db, userId: string): Promise<Student | null> {
  const r = await q.query(
    `select u.id, u.name, u.phone, p.class, p.board, p.city, p.exam_id, to_char(p.exam_date, 'YYYY-MM-DD') as exam_date,
            p.weekday_hours, p.weekend_hours, coalesce(p.pack_id, $2) as pack_id, p.parent_name
     from app_user u join student_profile p on p.user_id = u.id where u.id = $1`, [userId, DEFAULT_PACK]);
  const x = r.rows[0];
  if (!x) return null;
  return { id: x.id, name: x.name, phone: x.phone, className: x.class, board: x.board, city: x.city, examId: x.exam_id, examDate: x.exam_date,
    weekdayHours: Number(x.weekday_hours), weekendHours: Number(x.weekend_hours), packId: x.pack_id, parentName: x.parent_name };
}
