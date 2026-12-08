# Original past JEE questions (full text)

meth decided on 8 Dec 2026 to show original past JEE questions in the app for now, accepting the copyright risk,
with a later task to replace them with our own twin questions (see `content/jee/LATER.md`).

## Files

`<exam>/<subject>/<chapter-slug>.jsonl`, one question per line:

```json
{"id":"jm-2026-01-22-e-sr-01","exam":"JEE Main","date":"2026-01-22","shift":"evening","type":"mcq",
 "stem":"The number of elements in the relation $R=\\{(x,y): 4x^2+y^2<52,\\ x,y\\in\\mathbb{Z}\\}$ is",
 "options":["$86$","$67$","$89$","$77$"],"answer":"D",
 "source":"examside","url":"https://questions.examside.com/past-years/jee/question/...","verified":true}
```

- `stem` and `options` keep maths as LaTeX between `$...$`. The app renders it with KaTeX.
- `type` is `mcq` (4 options, `answer` A-D) or `num` (no options, `answer` is the number). The app only uses `mcq` for now.
- `source`: `nta` or `jeeadv` (official paper) or `examside`. Prefer official; `url` points at the exact page or PDF.
- `verified: true` only when someone (or a script) re-solved the question and got the official answer.
- No solutions are copied: coaching sites own their solutions.

`content/tools/import-pyq-originals.mjs` turns the chapters that belong to a pack (Sets unit: `sets-and-relations`, `functions`)
into `content/packs/maths-srf/questions.pyq-original.json`, which the seed and `npm run db:update` load like any other question file.
