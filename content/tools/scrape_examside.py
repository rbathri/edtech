#!/usr/bin/env python3
"""Downloads past JEE Main questions from examside for our index. Needs only Python 3.8+ (no extra packages).
  python3 scrape_examside.py          -> all chapters (about 14,000 pages, roughly an hour)
  python3 scrape_examside.py --test   -> only Sets and Relations (about 125 pages, 2 minutes)
Output in the current folder: examside-<subject>.jsonl.gz, one line per question page.
Safe to stop (Ctrl+C) and re-run: pages already saved are skipped."""
import gzip, json, os, re, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

CHAPTERS = json.loads('''{"mathematics": ["3d-geometry", "application-of-derivatives", "area-under-the-curves", "binomial-theorem", "circle", "complex-numbers", "definite-integration", "differential-equations", "differentiation", "ellipse", "functions", "height-and-distance", "hyperbola", "indefinite-integrals", "inverse-trigonometric-functions", "limits-continuity-and-differentiability", "logarithm", "mathematical-induction", "mathematical-reasoning", "matrices-and-determinants", "parabola", "permutations-and-combinations", "probability", "properties-of-triangle", "quadratic-equation-and-inequalities", "sequences-and-series", "sets-and-relations", "statistics", "straight-lines-and-pair-of-straight-lines", "trigonometric-functions-and-equations", "trigonometric-ratio-and-identites", "vector-algebra"], "physics": ["alternating-current", "atoms-and-nuclei", "capacitor", "center-of-mass", "circular-motion", "communication-systems", "current-electricity", "dual-nature-of-radiation", "elasticity", "electromagnetic-induction", "electromagnetic-waves", "electronic-devices", "electrostatics", "fluid-mechanics", "geometrical-optics", "gravitation", "kinetic-theory-of-gases", "laws-of-motion", "magnetic-properties-of-matter", "magnetics", "motion-in-a-plane", "motion-in-a-straight-line", "rotational-motion", "simple-harmonic-motion", "thermal-properties-of-matter", "thermodynamics", "units-and-measurements", "vector-algebra", "wave-optics", "waves", "work-power-and-energy"], "chemistry": ["alcohols-phenols-and-ethers", "aldehydes-ketones-and-carboxylic-acids", "basics-of-organic-chemistry", "biomolecules", "chemical-bonding-and-molecular-structure", "chemical-equilibrium", "chemical-kinetics-and-nuclear-chemistry", "chemistry-in-everyday-life", "compounds-containing-nitrogen", "coordination-compounds", "d-and-f-block-elements", "electrochemistry", "environmental-chemistry", "gaseous-state", "haloalkanes-and-haloarenes", "hydrocarbons", "hydrogen", "ionic-equilibrium", "isolation-of-elements", "p-block-elements", "periodic-table-and-periodicity", "polymers", "practical-organic-chemistry", "redox-reactions", "s-block-elements", "salt-analysis", "solid-state", "solutions", "some-basic-concepts-of-chemistry", "structure-of-atom", "surface-chemistry", "thermodynamics"]}''')
BASE = 'https://questions.examside.com'
TEST = '--test' in sys.argv
PARALLEL, PAUSE, KEEP = 3, 0.3, 20000

def get(url, tries=4):
    for t in range(1, tries + 1):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (study index script)', 'Accept': 'text/html'})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            err = 'HTTP %d' % e.code
        except Exception as e:
            err = str(e)
        if t == tries:
            print('  failed', url, err); return None
        time.sleep(2 * t)

def extract(html):
    """Keep only what is needed to rebuild the question: embedded JSON data and the visible page markup (with LaTeX)."""
    out = {}
    m = re.search(r'<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>', html)
    if m: out['nextData'] = m.group(1)[:KEEP * 4]
    ld = re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>([\s\S]*?)</script>', html)
    if ld: out['jsonLd'] = [s[:KEEP] for s in ld]
    m = re.search(r'window\.__NUXT__\s*=\s*([\s\S]*?)</script>', html)
    if m: out['nuxt'] = m.group(1)[:KEEP * 4]
    m = re.search(r'<title>([\s\S]*?)</title>', html)
    if m: out['title'] = m.group(1).strip()
    body = re.sub(r'<(script|style|svg)[\s\S]*?</\1>', '', html)
    m = re.search(r'<main[\s\S]*?</main>', body) or re.search(r'<body[\s\S]*</body>', body)
    out['html'] = re.sub(r'\s+', ' ', m.group(0) if m else body)[:KEEP * 2]
    return out

def load(path):
    if not os.path.exists(path): return []
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        return [l for l in f.read().split('\n') if l.strip()]

def save(path, lines):
    tmp = path + '.tmp'
    with gzip.open(tmp, 'wt', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    os.replace(tmp, path)

link_re = re.compile(r'href="(?:https://questions\.examside\.com)?(/past-years/jee/question/[^"#?]+)"')
total = 0
with ThreadPoolExecutor(PARALLEL) as pool:
    for subject, slugs in CHAPTERS.items():
        if TEST and subject != 'mathematics': continue
        path = 'examside-%s.jsonl.gz' % subject
        lines = load(path)
        seen = {json.loads(l)['url'] for l in lines}
        for slug in slugs:
            if TEST and slug != 'sets-and-relations': continue
            page = get('%s/past-years/jee/jee-main/%s/%s' % (BASE, subject, slug))
            if not page: continue
            links = list(dict.fromkeys(BASE + p for p in link_re.findall(page)))
            todo = [u for u in links if u not in seen]
            print('%s/%s: %d questions, %d to fetch' % (subject, slug, len(links), len(todo)), flush=True)
            for i in range(0, len(todo), PARALLEL):
                batch = todo[i:i + PARALLEL]
                for url, html in zip(batch, pool.map(get, batch)):
                    if html:
                        rec = {'subject': subject, 'chapter': slug, 'n': links.index(url) + 1, 'url': url}
                        rec.update(extract(html))
                        lines.append(json.dumps(rec, ensure_ascii=False)); seen.add(url)
                time.sleep(PAUSE)
            save(path, lines)  # save after every chapter
            total += len(todo)
print('Done. Fetched %d new pages. Upload the examside-*.jsonl.gz files to the edtech Drive folder.' % total)
