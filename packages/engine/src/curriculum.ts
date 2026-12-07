import type { CurriculumPack, ExamBlueprint, SubTopic } from './types.js';

/** Throws on a pack that would break the engine. Run this in CI for every pack. */
export function validatePack(p: CurriculumPack): void {
  const ids = new Set(p.subTopics.map(s => s.id));
  const top = p.levels.length;
  p.levels.forEach((l, i) => { if (l.level !== i + 1) throw new Error(`${p.id}: levels must be numbered 1..${top} in order`); });
  if (ids.size !== p.subTopics.length) throw new Error(`${p.id}: duplicate sub-topic ids`);
  for (const s of p.subTopics) {
    if (s.minLevel < 1 || s.minLevel > top) throw new Error(`${s.id}: minLevel out of range`);
    if (s.maxLevel != null && (s.maxLevel < s.minLevel || s.maxLevel > top)) throw new Error(`${s.id}: maxLevel out of range`);
    for (const r of s.prerequisites) if (!ids.has(r)) throw new Error(`${s.id}: unknown prerequisite ${r}`);
  }
  topoOrder(p.subTopics); // throws on a cycle
  for (const e of p.exams) {
    if (e.targetLevel < 1 || e.targetLevel > top) throw new Error(`${e.id}: targetLevel out of range`);
    for (const [k, w] of Object.entries(e.weights)) {
      if (!ids.has(k)) throw new Error(`${e.id}: weight for unknown sub-topic ${k}`);
      if (![1, 2, 3].includes(w)) throw new Error(`${e.id}.${k}: weight must be 1, 2 or 3`);
    }
  }
}

/** Sub-topics in prerequisite order. */
export function topoOrder(subs: SubTopic[]): string[] {
  const by = new Map(subs.map(s => [s.id, s]));
  const out: string[] = [], state = new Map<string, 1 | 2>();
  const visit = (id: string) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) throw new Error(`prerequisite cycle at ${id}`);
    state.set(id, 1);
    for (const r of by.get(id)!.prerequisites) visit(r);
    state.set(id, 2); out.push(id);
  };
  subs.forEach(s => visit(s.id));
  return out;
}

export function examOf(p: CurriculumPack, examId: string): ExamBlueprint {
  const e = p.exams.find(x => x.id === examId);
  if (!e) throw new Error(`exam ${examId} not in pack ${p.id}`);
  return e;
}

export function subsForExam(p: CurriculumPack, examId: string): SubTopic[] {
  const w = examOf(p, examId).weights;
  return p.subTopics.filter(s => w[s.id]);
}
