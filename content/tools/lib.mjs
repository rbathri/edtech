// Shared helpers for content tools. Deterministic: same seed, same questions.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export function shuffle(r, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const roster = xs => '{' + [...xs].sort((a, b) => a - b).join(', ') + '}';
export const rosterOrEmpty = xs => (xs.length ? roster(xs) : '∅');
/** Answer first, then distractors; drops duplicates and fills from fallbacks until there are 4. */
export function options(answer, distractors, fallbacks = []) {
  const out = [String(answer)];
  for (const d of [...distractors, ...fallbacks]) { const s = String(d); if (!out.includes(s) && out.length < 4) out.push(s); }
  if (out.length < 4) throw new Error(`not enough distinct options for answer ${answer}`);
  return out;
}
