'use client';
import { useState, useTransition } from 'react';
import { shareReportAction } from '../actions';

export function ShareReport({ period, lang, hasPhone }: { period: number; lang: string; hasPhone: boolean }) {
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const share = (open: boolean) => start(async () => {
    const r = await shareReportAction(period, lang);
    try { await navigator.clipboard.writeText(r.text); } catch { /* clipboard may be blocked; WhatsApp link still works */ }
    setDone(open ? 'Opening WhatsApp…' : 'Copied. Paste it into WhatsApp.');
    if (open) window.open(r.link, '_blank', 'noopener');
  });
  return (
    <div className="acts">
      <button className="pri" onClick={() => share(true)} disabled={pending}>{hasPhone ? 'Send on WhatsApp' : 'Open WhatsApp'}</button>
      <button className="ghost" onClick={() => share(false)} disabled={pending}>Copy message</button>
      {done && <span className="small mute" role="status">{done}</span>}
    </div>
  );
}
