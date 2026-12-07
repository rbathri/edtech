'use client';
import { useActionState } from 'react';
import { sendCodeAction, type FormState } from '../actions';

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(sendCodeAction, undefined);
  return (
    <form action={action} className="panel">
      <div className="field">
        <label htmlFor="phone">Mobile number</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" required />
        {state?.error && <span className="err" role="alert">{state.error}</span>}
      </div>
      <button className="pri" disabled={pending}>{pending ? 'Sending…' : 'Send code'}</button>
    </form>
  );
}
