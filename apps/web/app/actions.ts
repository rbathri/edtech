'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Confidence } from '@edtech/engine';
import { db } from '@/lib/db';
import { requestCode, verifyCode, OtpError, otpMessage } from '@/lib/otp';
import { setSession, clearSession, requireUserId } from '@/lib/session';
import { saveProfile, ValidationError, type ProfileInput } from '@/lib/students';
import { nextQuestion, answerQuestion, finishAssessment, type Review } from '@/lib/assessment';
import { lockSwotAndPlan } from '@/lib/planning';
import { nextStep } from '@/lib/nav';
import { startSession, answerInSession, finishSession, sessionView, markLearned, type Purpose } from '@/lib/progress';
import { parentMessageFor, shareReport } from '@/lib/reports';
import { isParentLang } from '@/lib/parentMessage';
import { rateSwot, rateStep, flagItem, type FlagReason } from '@/lib/feedback';
import { isAdmin, reviewItem } from '@/lib/admin';
import { replan } from '@/lib/planning';

export type FormState = { error?: string; errors?: Record<string, string>; ok?: string } | undefined;
const flash = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 600 };

export async function sendCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const { phone, devCode } = await requestCode(db(), String(fd.get('phone') ?? ''));
    const c = await cookies();
    c.set('otp_phone', phone, flash);
    if (devCode) c.set('otp_dev', devCode, flash); else c.delete('otp_dev');
  } catch (e) {
    if (e instanceof OtpError) return { error: otpMessage[e.reason] };
    throw e;
  }
  redirect('/login/verify');
}

export async function verifyCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const c = await cookies();
  const phone = c.get('otp_phone')?.value;
  if (!phone) redirect('/login');
  let dest: string;
  try {
    const { userId } = await verifyCode(db(), phone, String(fd.get('code') ?? ''));
    await setSession(userId);
    c.delete('otp_phone'); c.delete('otp_dev');
    dest = await nextStep(db(), userId);
  } catch (e) {
    if (e instanceof OtpError) return { error: otpMessage[e.reason] };
    throw e;
  }
  redirect(dest);
}

export async function saveProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const s = (k: string) => String(fd.get(k) ?? '').trim();
  const input: ProfileInput = {
    name: s('name'), className: s('className'), board: s('board'), city: s('city'), examId: s('examId'), examDate: s('examDate'),
    weekdayHours: Number(s('weekdayHours')), weekendHours: Number(s('weekendHours')), lang: s('lang') || undefined,
    consentBy: s('consentBy') as ProfileInput['consentBy'], parentName: s('parentName'), parentPhone: s('parentPhone'),
    whatsappOptIn: fd.get('whatsappOptIn') === 'on',
  };
  try {
    await saveProfile(db(), userId, input);
  } catch (e) {
    if (e instanceof ValidationError) return { errors: e.fields };
    throw e;
  }
  redirect(await nextStep(db(), userId));
}

export async function getNextQuestionAction() {
  return nextQuestion(db(), await requireUserId());
}

export async function submitAnswerAction(itemId: string, choice: number, confidence: Confidence, seconds: number) {
  return answerQuestion(db(), await requireUserId(), itemId, choice, confidence, seconds);
}

export async function finishAssessmentAction() {
  await finishAssessment(db(), await requireUserId());
  redirect('/swot');
}

export async function submitReviewAction(_: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const ids = fd.getAll('sub').map(String);
  const review: Record<string, Review> = Object.fromEntries(ids.map(id => [id, {
    agree: fd.get(`agree:${id}`) !== 'no', rating: Number(fd.get(`rating:${id}`) || 3), covered: fd.get(`covered:${id}`) === 'on',
  }]));
  await lockSwotAndPlan(db(), userId, review);
  if (fd.get('accuracy')) await rateSwot(db(), userId, Number(fd.get('accuracy')));
  redirect('/plan');
}

export async function logoutAction() {
  await clearSession();
  redirect('/');
}

// ---------- daily loop, mocks, reports (week 4) ----------

const PURPOSES: Purpose[] = ['practice', 'revise', 'step_test', 'topic_mock', 'gate_mock', 'full_mock', 'final_mock', 'tier_practice'];

export async function startSessionAction(fd: FormData) {
  const userId = await requireUserId();
  const purpose = String(fd.get('purpose')) as Purpose;
  if (!PURPOSES.includes(purpose)) throw new Error('bad request');
  const id = await startSession(db(), userId, purpose, { subTopicId: fd.get('sub') ? String(fd.get('sub')) : undefined, tier: fd.get('tier') ? String(fd.get('tier')) : undefined });
  redirect(`/quiz/${id}`);
}

export async function learnedAction() {
  const userId = await requireUserId();
  await markLearned(db(), userId);
  redirect('/today');
}


export async function sessionStateAction(id: string) {
  const userId = await requireUserId();
  return sessionView(db(), userId, id);
}

export async function sessionAnswerAction(id: string, itemId: string, choice: number, confidence: Confidence, seconds: number) {
  const userId = await requireUserId();
  return answerInSession(db(), userId, id, itemId, choice, confidence, seconds);
}

export async function finishSessionAction(id: string) {
  const userId = await requireUserId();
  await finishSession(db(), userId, id);
  redirect(`/quiz/${id}`);
}

/** The parent message in a language (Claude-written when the API key is set; the template otherwise). */
export async function parentMessageAction(periodDays: number, lang: string) {
  const userId = await requireUserId();
  const p = [1, 7, 30, 91].includes(periodDays) ? periodDays : 7;
  const r = await parentMessageFor(db(), userId, p, isParentLang(lang) ? lang : 'English');
  return r.message;
}

/** Marks the report as shared and returns the WhatsApp link; the page copies the text too. */
export async function shareReportAction(periodDays: number, lang = 'English') {
  const userId = await requireUserId();
  const p = [1, 7, 30, 91].includes(periodDays) ? periodDays : 7;
  const r = await shareReport(db(), userId, p, isParentLang(lang) ? lang : 'English');
  return { text: r.message.text, link: r.link };
}

// ---------- pilot feedback, replanning, team view (week 8) ----------
export async function rateSwotAction(fd: FormData) {
  const userId = await requireUserId();
  await rateSwot(db(), userId, Number(fd.get('accuracy')));
  redirect('/swot');
}

export async function rateStepAction(fd: FormData) {
  const userId = await requireUserId();
  await rateStep(db(), userId, String(fd.get('sub')), Number(fd.get('level')), Number(fd.get('rating')), String(fd.get('comment') ?? ''));
  redirect('/today');
}

export async function flagItemAction(_: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  try { await flagItem(db(), userId, String(fd.get('item')), String(fd.get('reason')) as FlagReason, String(fd.get('note') ?? '')); }
  catch { return { error: 'Could not send the report. Try again.' }; }
  return { ok: 'Thanks. The team will check this question.' };
}

export async function replanAction() {
  const userId = await requireUserId();
  await replan(db(), userId);
  redirect('/plan?rebuilt=1');
}

export async function reviewItemAction(fd: FormData) {
  const userId = await requireUserId();
  if (!(await isAdmin(db(), userId))) throw new Error('not allowed');
  await reviewItem(db(), userId, String(fd.get('item')), String(fd.get('verdict')) as 'approve' | 'fix' | 'reject', String(fd.get('notes') ?? ''));
  redirect(String(fd.get('back') || '/admin/questions'));
}
