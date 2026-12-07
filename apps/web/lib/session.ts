import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { signSession, verifySession, SESSION_DAYS } from './token';

const COOKIE = 'sid';

export async function setSession(userId: string) {
  (await cookies()).set(COOKIE, await signSession(userId), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86400,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUserId(): Promise<string | null> {
  return verifySession((await cookies()).get(COOKIE)?.value);
}

export async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) redirect('/login');
  return id;
}
