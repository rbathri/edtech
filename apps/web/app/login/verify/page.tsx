import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { VerifyForm } from './VerifyForm';

export const dynamic = 'force-dynamic';

export default async function VerifyPage() {
  const c = await cookies();
  const phone = c.get('otp_phone')?.value;
  if (!phone) redirect('/login');
  const dev = c.get('otp_dev')?.value;
  return (
    <>
      <h1>Enter your code</h1>
      <p className="mute">Sent to {phone.replace(/^\+91/, '+91 ')}. <a href="/login">Change number</a></p>
      {dev && <p className="note small">Text messages are not set up yet, so here is your code for this test version: <b>{dev}</b></p>}
      <VerifyForm />
    </>
  );
}
