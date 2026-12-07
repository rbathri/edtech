import { addDays, buildReport, daysBetween, dailyMinutes, examOf, focusRung, mastery, overallLevel, parentReportText, planStatus, subsForExam, type Report } from '@edtech/engine';
import type { Db } from './db';
import { loadPack } from './curriculum';
import { getStudent } from './students';
import { activePlan } from './planning';
import { latestTheta, rungsDone, thetaBefore, todayIST } from './progress';

export const PERIODS = [1, 7, 30, 91] as const;
const fmtDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export interface StudentReport { report: Report; text: string; parentPhone: string | null; parentName: string | null; whatsappOptIn: boolean; levels: { name: string; theta: number; mastery: number }[] }

export async function studentReport(q: Db, userId: string, periodDays: number, date = todayIST()): Promise<StudentReport | null> {
  const st = await getStudent(q, userId);
  if (!st) return null;
  const { pack } = await loadPack(q, st.packId);
  const exam = examOf(pack, st.examId), subs = subsForExam(pack, st.examId);
  const ap = await activePlan(q, userId);
  const from = addDays(date, -(periodDays - 1));
  const [now, before, done, logs, tests, lastLog, parent] = await Promise.all([
    latestTheta(q, userId), thetaBefore(q, userId, from), rungsDone(q, userId),
    q.query(`select coalesce(sum(minutes), 0)::int as m from study_log where student_id = $1 and day between $2 and $3`, [userId, from, date]),
    q.query(`select score_pct from test_session where student_id = $1 and finished_at is not null and purpose in ('step_test', 'topic_mock', 'gate_mock', 'full_mock')
             and (finished_at at time zone 'Asia/Kolkata')::date between $2 and $3`, [userId, from, date]),
    q.query(`select to_char(max(day), 'YYYY-MM-DD') as d from study_log where student_id = $1`, [userId]),
    q.query(`select u.phone, u.name, l.whatsapp_opt_in from parent_link l join app_user u on u.id = l.parent_id where l.student_id = $1 limit 1`, [userId]),
  ]);
  let planned = 0;
  if (ap) for (let d = ap.start > from ? ap.start : from; d <= date; d = addDays(d, 1)) planned += dailyMinutes(d, st.weekdayHours, st.weekendHours);
  const focus = ap ? focusRung(ap.plan, done) : null;
  const behind = ap ? -Math.min(0, planStatus(ap.plan, ap.start, date, focus).stepsAhead) : 0;
  const last = lastLog.rows[0]?.d as string | null;
  const daysSince = ap && daysBetween(ap.start, date) >= 3 ? (last ? daysBetween(last, date) : daysBetween(ap.start, date)) : null;
  const target = (s: (typeof subs)[number]) => Math.min(exam.targetLevel, s.maxLevel ?? exam.targetLevel);
  const levels = subs.map(s => ({ name: s.name, theta: now[s.id] ?? 0, mastery: mastery(now[s.id] ?? 0, target(s)) }));
  const weakest = [...levels].filter(l => l.mastery < 70).sort((a, b) => a.mastery - b.mastery)[0] ?? null;
  const report = buildReport({
    periodDays, plannedMinutes: planned, studiedMinutes: logs.rows[0].m, tests: tests.rows.map(x => ({ score: x.score_pct })),
    stepsCleared: Object.values(done).filter(d => d >= from && d <= date).length,
    levelFrom: overallLevel(subs, exam, { ...now, ...before }), levelNow: overallLevel(subs, exam, now), targetLevel: exam.targetLevel,
    gains: subs.map(s => ({ name: s.name, gain: (now[s.id] ?? 0) - (before[s.id] ?? now[s.id] ?? 0) })),
    weakest: weakest && { name: weakest.name, mastery: weakest.mastery }, daysSinceStudy: daysSince, stepsBehind: behind,
  });
  const first = st.name.trim().split(/\s+/)[0] || st.name;
  const text = parentReportText(first, pack.unit, exam.name, fmtDate(date), report);
  const p = parent.rows[0];
  return { report, text, parentPhone: p?.phone ?? null, parentName: p?.name ?? st.parentName, whatsappOptIn: !!p?.whatsapp_opt_in, levels };
}

/** Stores the report that was shared, so the team can see what parents received. */
export async function saveReport(q: Db, userId: string, periodDays: number, date = todayIST()) {
  const r = await studentReport(q, userId, periodDays, date);
  if (!r) throw new Error('profile missing');
  await q.query(`insert into report (student_id, period_days, data, parent_text) values ($1, $2, $3, $4)`, [userId, periodDays, JSON.stringify(r.report), r.text]);
  return r;
}

/** wa.me link that opens WhatsApp with the message ready to send (no WhatsApp Business account needed). */
export const whatsappLink = (phone: string | null, text: string) =>
  `https://wa.me/${phone ? phone.replace(/^\+/, '') : ''}?text=${encodeURIComponent(text)}`;
