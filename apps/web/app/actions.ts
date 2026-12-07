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

export type FormState = { error?: string; errors?: Record<string, string> } | undefined;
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
  redirect('/plan');
}

export async function logoutAction() {
  await clearSession();
  redirect('/');
}
