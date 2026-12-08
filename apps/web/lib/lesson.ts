// Lesson and formula-sheet shapes, as stored in the lesson and formula_sheet tables (compiled by content/tools/lessons.mjs).
// Also builds the teacher narration that the browser reads aloud.

export type Diagram =
  | { type: 'venn1'; caption: string; label: string; inside?: string; outside?: string; universe?: string; shade?: ('in' | 'out')[] }
  | { type: 'venn2'; caption: string; labels: [string, string]; regions?: Partial<Record<'a' | 'ab' | 'b' | 'out', string>>; shade?: string[]; universe?: string; disjoint?: boolean; subset?: boolean }
  | { type: 'venn3'; caption: string; labels: [string, string, string]; regions?: Partial<Record<'a' | 'b' | 'c' | 'ab' | 'bc' | 'ca' | 'abc' | 'out', string>>; shade?: string[]; universe?: string }
  | { type: 'mapping'; caption: string; from: { label: string; items: string[] }; to: { label: string; items: string[] }; arrows: [number, number][]; rule?: string }
  | { type: 'numberLine'; caption: string; min: number; max: number; step?: number; intervals?: { from: number; to: number; lo: '[' | '('; hi: ']' | ')'; label?: string }[]; points?: { x: number; label?: string; filled?: boolean }[] }
  | { type: 'grid'; caption: string; min: number; max: number; points: { x: number; y: number; label?: string }[] }
  | { type: 'plot'; caption: string; x: [number, number]; y: [number, number]; curves: { label?: string; pts: ([number, number] | null)[]; color?: string }[]; hlines?: number[]; vlines?: number[] }
  | { type: 'nested'; caption: string; labels: string[]; examples?: string[] }
  | { type: 'flow'; caption: string; nodes: string[]; edges?: string[] }
  | { type: 'table'; caption: string; head: string[]; rows: string[][]; highlight?: [number, number][] }
  | { type: 'arrow'; caption: string; nodes: string[]; edges: [number, number][] };

export interface LessonSection { heading: string; body: string[]; diagram?: Diagram; say?: string }
export interface WorkedExample { title?: string; problem: string; diagram?: Diagram; steps: string[]; answer: string; say?: string }
export interface Lesson {
  subTopicId: string; level: number; title: string; intro: string;
  sections: LessonSection[]; examples: WorkedExample[]; keyNotes: string[];
  applications: { title: string; text: string }[]; mistakes?: string[]; outro?: string;
}
export interface FormulaSheet { subTopicId: string; title: string; groups: { heading: string; items: { f: string; note?: string }[] }[] }

/** The lesson for a step: the exact level, else the nearest one below, else the lowest one. */
export function lessonFor<T extends { subTopicId: string; level: number }>(all: T[], subTopicId: string, level: number): T | null {
  const mine = all.filter(l => l.subTopicId === subTopicId);
  return mine.filter(l => l.level <= level).sort((a, b) => b.level - a.level)[0] ?? mine.sort((a, b) => a.level - b.level)[0] ?? null;
}

// ---------- narration ----------
const WORDS: [RegExp, string][] = [
  [/f⁻¹/g, 'f inverse'], [/g⁻¹/g, 'g inverse'], [/⁻¹/g, ' inverse'],
  [/∘/g, ' composed with '], [/∪/g, ' union '], [/∩/g, ' intersection '], [/⊆/g, ' is a subset of '], [/⊂/g, ' is a proper subset of '],
  [/⊄/g, ' is not a subset of '], [/∉/g, ' does not belong to '], [/∈/g, ' belongs to '], [/∅/g, 'the empty set'], [/∀/g, 'for every '], [/∃/g, 'there is '],
  [/×/g, ' cross '], [/≤/g, ' is less than or equal to '], [/≥/g, ' is greater than or equal to '], [/≠/g, ' is not equal to '], [/⇒/g, ', so '],
  [/⇔/g, ' if and only if '], [/→/g, ' to '], [/↦/g, ' maps to '], [/√/g, 'root '], [/ℕ/g, 'N'], [/ℤ/g, 'Z'], [/ℚ/g, 'Q'], [/ℝ/g, 'R'],
  [/A′/g, 'A complement'], [/B′/g, 'B complement'], [/C′/g, 'C complement'], [/′/g, ' complement'], [/²/g, ' squared'], [/³/g, ' cubed'],
  [/ⁿ/g, ' to the power n'], [/ᵐ/g, ' to the power m'], [/·/g, ' times '], [/−/g, ' minus '], [/±/g, ' plus or minus '], [/∞/g, 'infinity'], [/…/g, ' and so on '],
  [/\bn\(/g, 'n of '], [/\bP\(/g, 'P of '], [/\{\s*(\w+)\s*:/g, ' the set of all $1 such that '], [/\|([^|]+)\|/g, ' mod $1 '], [/</g, ' less than '], [/>/g, ' greater than '], [/=/g, ' equals '],
  [/\{/g, ' the set '], [/\}/g, ' '], [/\[/g, ' '], [/\]/g, ' '], [/\(/g, ' '], [/\)/g, ' '], [/\//g, ' over '], [/\*/g, ''], [/\s+/g, ' '],
];
/** Turns written maths into words a speech voice reads naturally. */
export function speakable(text: string): string {
  let s = ` ${text} `;
  s = s.replace(/(\d)\s*-\s*(\d)/g, '$1 minus $2').replace(/([a-zA-Z0-9)])\s*\+\s*/g, '$1 plus ');
  for (const [re, w] of WORDS) s = s.replace(re, w);
  return s.trim();
}

export interface Cue { id: string; text: string }
/** The script a teacher would say, block by block. Each cue points at the block on screen that it explains. */
export function narration(l: Lesson): Cue[] {
  const out: Cue[] = [{ id: 'intro', text: `${l.title}. ${l.intro}` }];
  l.sections.forEach((s, i) => {
    out.push({ id: `s${i}`, text: s.say ?? `${s.heading}. ${s.body.join(' ')}` });
    if (s.diagram) out.push({ id: `s${i}d`, text: `Look at the diagram. ${s.diagram.caption}` });
  });
  l.examples.forEach((e, i) => {
    out.push({ id: `e${i}`, text: e.say ?? `Now let us solve example ${i + 1} together. ${e.problem}` });
    if (e.diagram) out.push({ id: `e${i}d`, text: `See the diagram. ${e.diagram.caption}` });
    e.steps.forEach((st, k) => out.push({ id: `e${i}s${k}`, text: `Step ${k + 1}. ${st}` }));
    out.push({ id: `e${i}a`, text: `So the answer is: ${e.answer}` });
  });
  out.push({ id: 'keys', text: `Let me sum up the key points. ${l.keyNotes.map((k, i) => `Point ${i + 1}: ${k}`).join(' ')}` });
  out.push({ id: 'apps', text: `Where is this used? ${l.applications.map(a => `${a.title}. ${a.text}`).join(' ')}` });
  if (l.mistakes?.length) out.push({ id: 'mistakes', text: `Be careful about these common mistakes. ${l.mistakes.join(' ')}` });
  out.push({ id: 'end', text: l.outro ?? 'That is the lesson. Try the practice questions now, and come back to any part you want to hear again.' });
  return out.map(c => ({ id: c.id, text: speakable(c.text) }));
}
