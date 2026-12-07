import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Db } from './db';
import { sessionSecret } from './token';

export const OTP_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const RESEND_SECONDS = 30;
export const MAX_PER_HOUR = 5;

/** Indian mobile numbers by default: 10 digits starting 6-9 become +91XXXXXXXXXX. */
export function normalizePhone(raw: string): string | null {
  const s = raw.replace(/[\s\-().]/g, '');
  if (/^[6-9]\d{9}$/.test(s)) return '+91' + s;
  if (/^0[6-9]\d{9}$/.test(s)) return '+91' + s.slice(1);
  if (/^91[6-9]\d{9}$/.test(s)) return '+' + s;
  if (/^\+[1-9]\d{7,14}$/.test(s)) return s;
  return null;
}

export function devCodesAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_OTP === '1';
}

const otpSecret = () => process.env.OTP_SECRET || sessionSecret();
const hash = (phone: string, code: string) => createHmac('sha256', otpSecret()).update(`${phone}:${code}`).digest('hex');

export class OtpError extends Error {
  constructor(public reason: 'invalid_phone' | 'too_soon' | 'too_many_requests' | 'no_sms' | 'expired' | 'too_many_attempts' | 'wrong_code') { super(reason); }
}

/** Sends a code. Without an SMS provider, returns it so the page can show it (pilot and development only). */
export async function requestCode(q: Db, rawPhone: string, now = new Date()): Promise<{ phone: string; devCode?: string }> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new OtpError('invalid_phone');
  const recent = await q.query<{ created_at: Date }>(
    `select created_at from otp_code where phone = $1 and created_at > $2::timestamptz - interval '1 hour' order by created_at desc`, [phone, now]);
  if (recent.rows[0] && now.getTime() - recent.rows[0].created_at.getTime() < RESEND_SECONDS * 1000) throw new OtpError('too_soon');
  if (recent.rows.length >= MAX_PER_HOUR) throw new OtpError('too_many_requests');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await q.query(`insert into otp_code (phone, code_hash, expires_at, created_at) values ($1, $2, $3::timestamptz + interval '${OTP_TTL_MINUTES} minutes', $3)`, [phone, hash(phone, code), now]);
  if (process.env.SMS_PROVIDER) {
    // Week 7: send through the SMS provider here (MSG91 or Twilio, with DLT template for India).
    throw new OtpError('no_sms');
  }
  if (!devCodesAllowed()) throw new OtpError('no_sms');
  return { phone, devCode: code };
}

/** Checks a code. On success, returns the user (created on first login) and whether onboarding is done. */
export async function verifyCode(q: Db, rawPhone: string, code: string, now = new Date()): Promise<{ userId: string; onboarded: boolean }> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new OtpError('invalid_phone');
  const r = await q.query<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts from otp_code where phone = $1 and used_at is null and expires_at > $2 order by created_at desc limit 1`, [phone, now]);
  const row = r.rows[0];
  if (!row) throw new OtpError('expired');
  if (row.attempts >= MAX_ATTEMPTS) throw new OtpError('too_many_attempts');
  const a = Buffer.from(row.code_hash, 'hex'), b = Buffer.from(hash(phone, code.trim()), 'hex');
  if (!/^\d{6}$/.test(code.trim()) || !timingSafeEqual(a, b)) {
    await q.query(`update otp_code set attempts = attempts + 1 where id = $1`, [row.id]);
    throw new OtpError(row.attempts + 1 >= MAX_ATTEMPTS ? 'too_many_attempts' : 'wrong_code');
  }
  await q.query(`update otp_code set used_at = $2 where id = $1`, [row.id, now]);
  const u = await q.query<{ id: string }>(
    `insert into app_user (role, name, phone) values ('student', '', $1)
     on conflict (phone) do update set phone = excluded.phone returning id`, [phone]);
  const userId = u.rows[0].id;
  const p = await q.query(`select 1 from student_profile where user_id = $1`, [userId]);
  return { userId, onboarded: p.rowCount === 1 };
}

export const otpMessage: Record<OtpError['reason'], string> = {
  invalid_phone: 'Enter a 10-digit mobile number.',
  too_soon: `Please wait ${RESEND_SECONDS} seconds before asking for another code.`,
  too_many_requests: 'Too many codes asked for this number. Try again in an hour.',
  no_sms: 'Text messages are not set up yet. Please try again later.',
  expired: 'That code has expired. Ask for a new one.',
  too_many_attempts: 'Too many wrong tries. Ask for a new code.',
  wrong_code: 'That code is not right. Check it and try again.',
};
