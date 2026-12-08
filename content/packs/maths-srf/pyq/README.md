# Past JEE questions (PYQs) for Sets, Relations and Functions

## What we store, and why not the original wording

Official JEE Main (NTA) and JEE Advanced (IIT) papers are public, but they carry "All rights reserved" and
Indian courts have treated question papers as copyright works owned by the paper-setter or the exam body
(Agarwala Publishing v Board of High School, 1966; Rupendra Kashyap v Jiwan Publishing, 1996). Reproducing
them in a paid product is not clearly covered by the education exceptions in section 52. Coaching sites
that list them also own their own solutions.

So for each past question we store only facts and our own words:

- exam, year, date, shift or paper, sub-topic, the official answer;
- a one-line summary written by us (`summary`), not the question text;
- one or more public links where the date and shift can be checked (`refs`, `refStatus`);
- where possible, the facts needed to re-compute the official answer (`check`), so a wrong record fails CI;
- the skills it needs (`skills`), which trace it back to Class 6 through `skills.json`;
- a **twin** in `questions.pyq.json`: our own question on the same idea with new numbers. Students practise the
  twin and see "Based on JEE Main 2019 (10 Jan, shift 1)".

If the team gets written permission from NTA / the JEE Advanced organising institute, the original text can be
added later as a field without changing anything else.

## Backtrack

`skills.json` lists every skill the past questions use. Each skill sits on a ladder step (sub-topic × level,
Class 6 to JEE Advanced) or, if this unit does not teach it, names the chapter that does (`external`).
`check-pyq.mjs` follows the prerequisites down to Class 6 and writes `backtrack.md`:

1. for every past question, the skills it needs, level by level from Class 6;
2. for every ladder step, how many past questions it leads to (to weight the study plan and the JEE exam weights);
3. skills taught outside this unit (for example quadratics, permutations, logarithms), which are gaps in the ladder today.

## Adding more

Add an entry to `index.json`, its twin to `questions.pyq.json`, any new skill to `skills.json`, then run
`npm run check:pyq`.
