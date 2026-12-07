'use client';
import { useActionState, useState } from 'react';
import { saveProfileAction, type FormState } from '../actions';

type Exam = { id: string; name: string; level: number; label: string };
type Init = { name: string; className: string; board: string; city: string; examId: string; examDate: string; weekdayHours: number; weekendHours: number; parentName: string };

const inMonths = (m: number) => { const d = new Date(); d.setMonth(d.getMonth() + m); return d.toISOString().slice(0, 10); };

export function OnboardingForm({ classes, exams, initial }: { classes: string[]; exams: Exam[]; initial?: Init }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfileAction, undefined);
  const [cls, setCls] = useState(initial?.className ?? 'Class 11');
  const adult = cls === 'Graduate' || cls === 'Dropper';
  const [consent, setConsent] = useState<'parent' | 'self_adult'>('parent');
  const err = (k: string) => state?.errors?.[k] && <span className="err">{state.errors[k]}</span>;
  return (
    <form action={action} className="panel">
      <div className="field"><label htmlFor="name">Your name</label><input id="name" name="name" defaultValue={initial?.name} autoComplete="name" required />{err('name')}</div>
      <div className="row">
        <div className="field"><label htmlFor="className">Class</label>
          <select id="className" name="className" value={cls} onChange={e => setCls(e.target.value)}>{classes.map(c => <option key={c}>{c}</option>)}</select>{err('className')}</div>
        <div className="field"><label htmlFor="board">Board</label>
          <select id="board" name="board" defaultValue={initial?.board || 'CBSE'}>{['CBSE', 'ICSE', 'State board', 'Other'].map(b => <option key={b}>{b}</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="city">City</label><input id="city" name="city" defaultValue={initial?.city} autoComplete="address-level2" /></div>
      <div className="row">
        <div className="field"><label htmlFor="examId">Target exam</label>
          <select id="examId" name="examId" defaultValue={initial?.examId ?? 'jm'}>{exams.map(e => <option key={e.id} value={e.id}>{e.name} (level {e.level})</option>)}</select>{err('examId')}</div>
        <div className="field"><label htmlFor="examDate">Exam date</label><input id="examDate" name="examDate" type="date" defaultValue={initial?.examDate ?? inMonths(12)} required />{err('examDate')}</div>
      </div>
      <div className="row">
        <div className="field"><label htmlFor="weekdayHours">Hours on a school day</label><input id="weekdayHours" name="weekdayHours" type="number" step="0.25" min="0.25" max="12" defaultValue={initial?.weekdayHours ?? 0.75} />{err('weekdayHours')}</div>
        <div className="field"><label htmlFor="weekendHours">Hours on a weekend day</label><input id="weekendHours" name="weekendHours" type="number" step="0.25" min="0.25" max="12" defaultValue={initial?.weekendHours ?? 1.5} />{err('weekendHours')}</div>
      </div>
      <h2>Parent or guardian</h2>
      {adult && (
        <div className="field">
          <label><input type="radio" name="consentBy" value="self_adult" checked={consent === 'self_adult'} onChange={() => setConsent('self_adult')} /> I am 18 or older</label>
          <label><input type="radio" name="consentBy" value="parent" checked={consent === 'parent'} onChange={() => setConsent('parent')} /> My parent or guardian agrees</label>
        </div>
      )}
      {!adult && <input type="hidden" name="consentBy" value="parent" />}
      {err('consentBy')}
      <div className="row">
        <div className="field"><label htmlFor="parentName">Parent&apos;s name</label><input id="parentName" name="parentName" defaultValue={initial?.parentName} />{err('parentName')}</div>
        <div className="field"><label htmlFor="parentPhone">Parent&apos;s mobile</label><input id="parentPhone" name="parentPhone" type="tel" inputMode="tel" />{err('parentPhone')}</div>
      </div>
      <div className="field"><label><input type="checkbox" name="whatsappOptIn" defaultChecked /> Send my parent a weekly progress report on WhatsApp</label></div>
      {!adult || consent === 'parent' ? <p className="small mute">By continuing, you confirm that your parent or guardian has read the <a href="/privacy" target="_blank">privacy notice</a> and agreed to you using this app.</p> : <p className="small mute">By continuing, you agree to the <a href="/privacy" target="_blank">privacy notice</a>.</p>}
      <button className="pri" disabled={pending}>{pending ? 'Saving…' : 'Save and start the assessment'}</button>
    </form>
  );
}
