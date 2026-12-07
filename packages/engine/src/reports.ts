// Report numbers come from the engine. Claude only turns these numbers into a parent message;
// it never decides a number, a level or a status.

export type Rag = 'green' | 'amber' | 'red';
export interface ReportData { periodDays: number; plannedMinutes: number; studiedMinutes: number; adherencePct: number; testsTaken: number; avgScorePct: number | null; levelNow: number; targetLevel: number; rag: Rag }

export function rag(adherencePct: number, avgScore: number | null): Rag {
  if (adherencePct >= 80 && (avgScore ?? 100) >= 60) return 'green';
  if (adherencePct >= 50) return 'amber';
  return 'red';
}

/** Prompt for Claude: numbers in, short message out. The response is checked to contain no new numbers. */
export function parentMessagePrompt(studentFirstName: string, d: ReportData, lang: string): string {
  return [
    `Write a WhatsApp message (max 80 words, in ${lang}) to the parent of ${studentFirstName} about their maths progress.`,
    `Use ONLY these facts and do not add any other numbers:`,
    JSON.stringify(d),
    `Tone: warm, factual, one concrete suggestion. No emojis.`,
  ].join('\n');
}

/** Guard: reject an LLM message that contains a number not present in the data. */
export function onlyKnownNumbers(text: string, d: ReportData): boolean {
  const known = new Set(Object.values(d).filter(v => typeof v === 'number').map(v => String(Math.round(v as number))));
  return (text.match(/\d+/g) ?? []).every(n => known.has(n));
}
