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

export interface ReportInput {
  periodDays: number;
  plannedMinutes: number;
  studiedMinutes: number;
  tests: { score: number }[];
  stepsCleared: number;
  levelFrom: number;
  levelNow: number;
  targetLevel: number;
  /** improvement per sub-topic name over the period, in levels */
  gains: { name: string; gain: number }[];
  /** weakest sub-topic against target depth, if any is below 70% */
  weakest: { name: string; mastery: number } | null;
  daysSinceStudy: number | null;
  stepsBehind: number;
}
export interface Report extends ReportData { levelFrom: number; stepsCleared: number; highlight: string; concern: string; alerts: string[] }

const r1 = (x: number) => Math.round(x * 10) / 10;

/** All report numbers and statements, from stored facts only. */
export function buildReport(i: ReportInput): Report {
  const adherencePct = i.plannedMinutes ? Math.round((100 * i.studiedMinutes) / i.plannedMinutes) : 100;
  const avg = i.tests.length ? Math.round(i.tests.reduce((a, t) => a + t.score, 0) / i.tests.length) : null;
  const alerts: string[] = [];
  if (i.daysSinceStudy != null && i.daysSinceStudy >= 3) alerts.push(`No study logged for ${i.daysSinceStudy} days.`);
  if (i.stepsBehind >= 2) alerts.push(`Behind plan by ${i.stepsBehind} level steps.`);
  let status = rag(adherencePct, avg);
  if (status === 'green' && alerts.length) status = 'amber';
  const best = [...i.gains].sort((a, b) => b.gain - a.gain)[0];
  return {
    periodDays: i.periodDays, plannedMinutes: i.plannedMinutes, studiedMinutes: i.studiedMinutes, adherencePct,
    testsTaken: i.tests.length, avgScorePct: avg, levelNow: r1(i.levelNow), levelFrom: r1(i.levelFrom), targetLevel: i.targetLevel,
    stepsCleared: i.stepsCleared, rag: status, alerts,
    highlight: best && best.gain >= 0.1 ? `${best.name} improved by ${r1(best.gain)} levels.` : 'Steady work on the plan.',
    concern: alerts[0] ?? (i.weakest ? `${i.weakest.name} is at ${i.weakest.mastery}% of the depth needed.` : 'None this period.'),
  };
}

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim() : `${min} min`);
export const PERIOD_LABEL: Record<number, string> = { 1: 'today', 7: 'this week', 30: 'this month', 91: 'this quarter' };
const RAG_TEXT: Record<Rag, string> = { green: 'On track', amber: 'Slightly behind, recoverable', red: 'Needs attention' };

/** The message a parent gets. A fixed template, so every number comes from the report. */
export function parentReportText(firstName: string, unit: string, examName: string, date: string, r: Report): string {
  return [
    `${firstName}’s ${unit} report, ${PERIOD_LABEL[r.periodDays] ?? `last ${r.periodDays} days`} (${date})`,
    `Status: ${RAG_TEXT[r.rag]} for ${examName}.`,
    `Effort: studied ${hm(r.studiedMinutes)} of ${hm(r.plannedMinutes)} planned (${r.adherencePct}%).`,
    `Progress: level ${r.levelFrom} → ${r.levelNow} of the ${r.targetLevel} needed. ${r.stepsCleared} level step${r.stepsCleared === 1 ? '' : 's'} cleared.`,
    `Tests: ${r.testsTaken ? `${r.testsTaken} taken, average ${r.avgScorePct}%` : 'none taken'}.`,
    `Highlight: ${r.highlight}`,
    `Concern: ${r.concern}`,
  ].join('\n');
}

// ---------- parent message in the parent's language (Claude rewrites the wording only) ----------
export const PARENT_LANGS = ['English', 'Hindi', 'Marathi', 'Gujarati', 'Bengali', 'Tamil', 'Telugu', 'Kannada', 'Malayalam'] as const;
export type ParentLang = (typeof PARENT_LANGS)[number];

/** Instructions and input for Claude: the template message in, the same facts in warmer words out. */
export function parentRewritePrompt(templateText: string, lang: ParentLang): { system: string; user: string } {
  return {
    system: [
      'You write short WhatsApp progress messages from a maths learning app to an Indian parent.',
      'You are given a factual report. Rewrite it as one warm, respectful message the parent can read in under a minute.',
      `Write in ${lang}${lang === 'English' ? '' : ', in its usual script, the way a teacher would write to a parent; keep maths topic names in English if that is clearer'}.`,
      'Rules:',
      '- Use only the facts in the report. Do not add, round, convert or calculate any number: copy every number exactly as it appears, with Western digits (0-9).',
      '- Keep the status, the study time, the level progress, the tests, the highlight and the concern.',
      '- End with one practical way the parent can help this week.',
      '- At most 90 words. Plain text, no emojis, no headings, no greeting placeholder like [Name].',
      'Reply with the message only.',
    ].join('\n'),
    user: templateText,
  };
}

const INDIC_ZERO = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];
/** Turns digits from Indian scripts into 0-9 so the number check sees them. */
export function toAsciiDigits(s: string): string {
  return s.replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g, ch => {
    const c = ch.charCodeAt(0), z = INDIC_ZERO.find(z0 => c >= z0 && c <= z0 + 9)!;
    return String(c - z);
  });
}
const numbersIn = (s: string) => toAsciiDigits(s).match(/\d+(?:\.\d+)?/g) ?? [];

/** Guard: every number in Claude's message must appear in the template message. Otherwise the template is sent. */
export function sameNumbersOnly(candidate: string, source: string): boolean {
  const allowed = new Set(numbersIn(source));
  return numbersIn(candidate).every(n => allowed.has(n));
}
