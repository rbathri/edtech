// Downloads past JEE Main questions from examside for our index. Run on a normal computer (needs Node 18 or newer).
//   node scrape-examside.mjs            -> all chapters (about 14,000 pages, roughly an hour)
//   node scrape-examside.mjs --test     -> only Sets and Relations (about 125 pages, 2 minutes)
// Output in the current folder: examside-<subject>.jsonl.gz, one line per question page.
// Safe to stop and re-run: pages already saved are skipped.
import { createWriteStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const CHAPTERS = {"mathematics": ["3d-geometry", "application-of-derivatives", "area-under-the-curves", "binomial-theorem", "circle", "complex-numbers", "definite-integration", "differential-equations", "differentiation", "ellipse", "functions", "height-and-distance", "hyperbola", "indefinite-integrals", "inverse-trigonometric-functions", "limits-continuity-and-differentiability", "logarithm", "mathematical-induction", "mathematical-reasoning", "matrices-and-determinants", "parabola", "permutations-and-combinations", "probability", "properties-of-triangle", "quadratic-equation-and-inequalities", "sequences-and-series", "sets-and-relations", "statistics", "straight-lines-and-pair-of-straight-lines", "trigonometric-functions-and-equations", "trigonometric-ratio-and-identites", "vector-algebra"], "physics": ["alternating-current", "atoms-and-nuclei", "capacitor", "center-of-mass", "circular-motion", "communication-systems", "current-electricity", "dual-nature-of-radiation", "elasticity", "electromagnetic-induction", "electromagnetic-waves", "electronic-devices", "electrostatics", "fluid-mechanics", "geometrical-optics", "gravitation", "kinetic-theory-of-gases", "laws-of-motion", "magnetic-properties-of-matter", "magnetics", "motion-in-a-plane", "motion-in-a-straight-line", "rotational-motion", "simple-harmonic-motion", "thermal-properties-of-matter", "thermodynamics", "units-and-measurements", "vector-algebra", "wave-optics", "waves", "work-power-and-energy"], "chemistry": ["alcohols-phenols-and-ethers", "aldehydes-ketones-and-carboxylic-acids", "basics-of-organic-chemistry", "biomolecules", "chemical-bonding-and-molecular-structure", "chemical-equilibrium", "chemical-kinetics-and-nuclear-chemistry", "chemistry-in-everyday-life", "compounds-containing-nitrogen", "coordination-compounds", "d-and-f-block-elements", "electrochemistry", "environmental-chemistry", "gaseous-state", "haloalkanes-and-haloarenes", "hydrocarbons", "hydrogen", "ionic-equilibrium", "isolation-of-elements", "p-block-elements", "periodic-table-and-periodicity", "polymers", "practical-organic-chemistry", "redox-reactions", "s-block-elements", "salt-analysis", "solid-state", "solutions", "some-basic-concepts-of-chemistry", "structure-of-atom", "surface-chemistry", "thermodynamics"]};
const BASE = 'https://questions.examside.com';
const test = process.argv.includes('--test');
const PARALLEL = 3, PAUSE_MS = 300, MAX_KEEP = 20000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (study index script)', accept: 'text/html' } });
      if (r.ok) return await r.text();
      if (r.status === 404) return null;
      throw new Error('HTTP ' + r.status);
    } catch (e) { if (t >= tries) { console.log('  failed', url, e.message); return null; } await sleep(2000 * t); }
  }
}

// Keep only what is needed to rebuild the question: embedded JSON data and the visible text near it.
function extract(html) {
  const out = {};
  const nd = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (nd) out.nextData = nd[1].slice(0, MAX_KEEP * 4);
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  if (ld.length) out.jsonLd = ld.map(s => s.slice(0, MAX_KEEP));
  const nuxt = html.match(/window\.__NUXT__\s*=\s*([\s\S]*?)<\/script>/);
  if (nuxt) out.nuxt = nuxt[1].slice(0, MAX_KEEP * 4);
  const title = html.match(/<title>([\s\S]*?)<\/title>/); if (title) out.title = title[1].trim();
  const main = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
  const body = (main.match(/<main[\s\S]*?<\/main>/) ?? main.match(/<body[\s\S]*<\/body>/) ?? [main])[0];
  out.html = body.replace(/\s+/g, ' ').slice(0, MAX_KEEP * 2);   // keeps tags + LaTeX source, drops scripts
  return out;
}

function done(file) {
  if (!existsSync(file)) return new Set();
  return new Set(gunzipSync(readFileSync(file)).toString().split('\n').filter(Boolean).map(l => JSON.parse(l).url));
}

let total = 0;
for (const [subject, slugs] of Object.entries(CHAPTERS)) {
  if (test && subject !== 'mathematics') continue;
  const file = `examside-${subject}.jsonl.gz`;
  const seen = done(file), lines = [];
  if (existsSync(file)) lines.push(...gunzipSync(readFileSync(file)).toString().split('\n').filter(Boolean));
  for (const slug of slugs) {
    if (test && slug !== 'sets-and-relations') continue;
    const listUrl = `${BASE}/past-years/jee/jee-main/${subject}/${slug}`;
    const list = await get(listUrl);
    if (!list) continue;
    const links = [...new Set([...list.matchAll(/href="(?:https:\/\/questions\.examside\.com)?(\/past-years\/jee\/question\/[^"#?]+)"/g)].map(m => BASE + m[1]))];
    const todo = links.filter(u => !seen.has(u));
    console.log(`${subject}/${slug}: ${links.length} questions, ${todo.length} to fetch`);
    for (let i = 0; i < todo.length; i += PARALLEL) {
      const batch = todo.slice(i, i + PARALLEL);
      const pages = await Promise.all(batch.map(get));
      batch.forEach((url, k) => { if (pages[k]) lines.push(JSON.stringify({ subject, chapter: slug, n: links.indexOf(url) + 1, url, ...extract(pages[k]) })); });
      await sleep(PAUSE_MS);
    }
    writeFileSync(file, gzipSync(lines.join('\n') + '\n'));   // save after every chapter
    total += todo.length;
  }
}
console.log(`Done. Fetched ${total} new pages. Upload the examside-*.jsonl.gz files to the edtech Drive folder.`);
