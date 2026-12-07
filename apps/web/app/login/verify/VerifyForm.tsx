'use client';
import { useActionState } from 'react';
import { verifyCodeAction, type FormState } from '../../actions';

export function VerifyForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(verifyCodeAction, undefined);
  return (
    <form action={action} className="panel">
      <div className="field">
        <label htmlFor="code">6-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required />
        {state?.error && <span className="err" role="alert">{state.error}</span>}
      </div>
      <button className="pri" disabled={pending}>{pending ? 'Checking…' : 'Log in'}</button>
    </form>
  );
}
