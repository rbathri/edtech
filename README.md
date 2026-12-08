# Exam-prep platform: Phase 1 MVP code

Code for the Phase 1 MVP (Sets, Relations and Functions, Class 6 to JEE Advanced). This folder is meant to become
the first commit of a GitHub repo. Google Drive is only a temporary home: it has no version
history for code, no reviews and no CI.

## Rule that shapes everything

**The engine is generic. A topic is data.** Adding a new topic (or class, or subject) means adding a
curriculum pack and questions, never changing engine code. Models decide the numbers
(ability, SWOT, plan, gates). Claude only writes text from those numbers.

## What is here

| Path | What it is |
|---|---|
| `content/packs/maths-srf/pack.json` | Curriculum graph: 9 levels (Class 6 to JEE Advanced), 11 sub-topics with prerequisites, hours and top level, 10 exam targets with weights |
| `content/packs/maths-srf/pack.json` → `tiers` | Five question tiers students can practise: Board, Topic-wise, JEE Main, JEE Advanced (by difficulty) and Most challenging (set by hand, kept out of step tests and mocks) |
| `content/packs/maths-srf/lessons/*.json` | 43 full lessons, one per step (sub-topic × level): sections with diagrams (Venn, arrow mappings, number lines, graphs, tables), worked examples step by step, key notes, applications, common mistakes. Read aloud by the app (browser speech, Indian English voice preferred) |
| `content/packs/maths-srf/formulas.json` | Formula sheet for each of the 11 sub-topics, shown at the end of the study plan and on /formulas |
| `content/packs/maths-srf/notes.json` | 37 short notes (fallback if a lesson is missing) |
| `content/packs/maths-srf/questions.foundation.json` | 127 Class 6 to 8 questions |
| `content/packs/maths-srf/questions.upper.json` | 256 Class 9-10 to JEE Advanced questions |
| `content/packs/maths-srf/questions.class9.json` | 28 more Class 9-10 questions: intervals, absolute value, two-set word problems |
| `content/packs/maths-srf/pyq/` | Past JEE Main, AIEEE and JEE Advanced questions for this unit: `index.json` (exam, date, shift, sub-topic, answer, reference link, our one-line summary), `skills.json` (the skills they need, each on a ladder step from Class 6), `backtrack.md` (generated: each question traced back to Class 6, and how many past questions each step leads to). See `pyq/README.md` |
| `content/packs/maths-srf/questions.pyq.json` | One twin per past question: our own question on the same idea with new numbers, answer re-solved by code |
| `content/packs/maths-srf/questions.sample.json` | 3 hand-written examples of the format, including draft and in-review statuses |
| `content/packs/maths-srf/spot-check.csv` | 10% sample of the bank for a person to skim |
| `content/tools/build-foundation.mjs`, `build-upper.mjs`, `build-class9.mjs` | Rebuild the question files (fixed seed, same output every time) |
| `content/tools/build-tiers.mjs` | 132 questions that fill the tiers, including 61 Most challenging ones |
| `content/tools/check-lessons.mjs` | Lesson checks: every step has a lesson, every sub-topic a formula sheet, diagrams valid, and worked-example answers re-computed by code |
| `content/tools/check-pyq.mjs` | Past-question checks: index fields and references, twins, official answers re-computed from the recorded facts, skill ladder (no cycles, no prerequisite above its skill), and writes `pyq/backtrack.md` |
| `content/tools/check-bank.mjs` | Automated checks: structure, 4 distinct options, level range, duplicates, and every computed answer solved again by separate brute-force code |
| `admin/review.html` | Question review screen. Open it in a browser, load the question files, mark each one, export a CSV |
| `db/schema.sql` | Postgres schema: curriculum graph, notes, question bank with review, users and parents, responses, ability, SWOT, plan, gates, reports |
| `db/seed.mjs` | Turns a pack into SQL. Upserts only, so it is safe to re-run on a live database with students |
| `db/update.mjs` | SQL for a live database: the safe-to-repeat schema additions plus the seed (`npm run db:update --silent > update.sql`, then run it in the Supabase SQL Editor) |
| `packages/engine/` | The engine: curriculum, ability (3PL IRT), adaptive test, SWOT, planner, daily loop and mocks, reports. 10 tests |
| `apps/web/` | Next.js student app: phone login with one-time code, onboarding with parent consent, adaptive diagnostic, SWOT with student review, study plan, daily tasks (learn, practise, step test, revise), topic, gate and full mocks, progress report with WhatsApp share, ratings and problem reports, privacy notice, and a team area (`/admin`: pilot dashboard and question review) for phones in `ADMIN_PHONES`. Server code in `apps/web/lib`, tests in `apps/web/test` |
| `.github/workflows/ci.yml` | CI: question checks, engine tests, database load on Postgres 16, web app tests, type check and build |

## Run it

```bash
npm install
npm test                                  # questions, engine, web app (web DB tests need DATABASE_URL)
psql "$DATABASE_URL" -f db/schema.sql
npm run db:seed --silent > seed.sql && psql "$DATABASE_URL" -f seed.sql
cp apps/web/.env.example apps/web/.env.local   # fill in DATABASE_URL and SESSION_SECRET
npm run dev                               # http://localhost:3000
```

Needs Node 20 or later and Postgres 14 or later.

Until an SMS provider is set up, the login code is shown on the screen. That happens in development, or in production when `ALLOW_DEV_OTP=1` (pilot only).

## Deploy (Vercel + Supabase)

1. Supabase: run `db/schema.sql` and the seed SQL on the database. Use the pooled connection string (port 6543) as `DATABASE_URL`.
2. Vercel: import this repo, set Root Directory to `apps/web` (framework Next.js), and add the env vars from `apps/web/.env.example`.

## Still to build (see the Phase 1 plan doc)

- A parent login
- SMS provider for login codes (DLT registration in India)
- `workers/intelligence`: Python IRT calibration job once real responses arrive
- Move the review screen into the app, with student flags feeding it
- Parent message in 9 Indian languages: Claude rewrites the wording only, every number is checked against the template (needs `ANTHROPIC_API_KEY`; English template otherwise). Built.
- Automatic WhatsApp sending for parent reports (WhatsApp Business API). Until then the student shares the report with one tap (wa.me link)
