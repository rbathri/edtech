#!/usr/bin/env python3
"""Downloads past JEE Main questions from examside for our index. Needs only Python 3.8+ (no extra packages).
  python3 scrape_examside.py          -> all chapters (about 14,000 pages, roughly an hour)
  python3 scrape_examside.py --test   -> only Sets and Relations (about 125 pages, 2 minutes)
Output in the current folder: examside-<subject>.jsonl.gz (one line per question page) and examside-sample-raw.html.gz.
  python3 scrape_examside.py --only mathematics   -> one subject only
Safe to stop (Ctrl+C) and re-run: pages already saved are skipped."""
import gzip, json, os, re, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

CHAPTERS = json.loads('''{"mathematics": ["3d-geometry", "application-of-derivatives", "area-under-the-curves", "binomial-theorem", "circle", "complex-numbers", "definite-integration", "differential-equations", "differentiation", "ellipse", "functions", "height-and-distance", "hyperbola", "indefinite-integrals", "inverse-trigonometric-functions", "limits-continuity-and-differentiability", "logarithm", "mathematical-induction", "mathematical-reasoning", "matrices-and-determinants", "parabola", "permutations-and-combinations", "probability", "properties-of-triangle", "quadratic-equation-and-inequalities", "sequences-and-series", "sets-and-relations", "statistics", "straight-lines-and-pair-of-straight-lines", "trigonometric-functions-and-equations", "trigonometric-ratio-and-identites", "vector-algebra"], "physics": ["alternating-current", "atoms-and-nuclei", "capacitor", "center-of-mass", "circular-motion", "communication-systems", "current-electricity", "dual-nature-of-radiation", "elasticity", "electromagnetic-induction", "electromagnetic-waves", "electronic-devices", "electrostatics", "fluid-mechanics", "geometrical-optics", "gravitation", "kinetic-theory-of-gases", "laws-of-motion", "magnetic-properties-of-matter", "magnetics", "motion-in-a-plane", "motion-in-a-straight-line", "rotational-motion", "simple-harmonic-motion", "thermal-properties-of-matter", "thermodynamics", "units-and-measurements", "vector-algebra", "wave-optics", "waves", "work-power-and-energy"], "chemistry": ["alcohols-phenols-and-ethers", "aldehydes-ketones-and-carboxylic-acids", "basics-of-organic-chemistry", "biomolecules", "chemical-bonding-and-molecular-structure", "chemical-equilibrium", "chemical-kinetics-and-nuclear-chemistry", "chemistry-in-everyday-life", "compounds-containing-nitrogen", "coordination-compounds", "d-and-f-block-elements", "electrochemistry", "environmental-chemistry", "gaseous-state", "haloalkanes-and-haloarenes", "hydrocarbons", "hydrogen", "ionic-equilibrium", "isolation-of-elements", "p-block-elements", "periodic-table-and-periodicity", "polymers", "practical-organic-chemistry", "redox-reactions", "s-block-elements", "salt-analysis", "solid-state", "solutions", "some-basic-concepts-of-chemistry", "structure-of-atom", "surface-chemistry", "thermodynamics"]}''')
BASE = 'https://questions.examside.com'
TEST = '--test' in sys.argv
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
SAMPLES = []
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

def svg_to_tex(m):
    """MathJax draws maths as SVG. Keep only the text that carries the formula (LaTeX/aria/title), drop the drawing."""
    svg = m.group(0)
    keep = re.findall(r'(?:data-latex|data-tex|aria-label|alttext)="([^"]*)"', svg) + re.findall(r'<title[^>]*>([\s\S]*?)</title>', svg)
    return '<mjx-tex>' + ' | '.join(keep) + '</mjx-tex>'

def extract(html):
    """Keep what is needed to rebuild the question: page data scripts and the question block, with maths kept as text."""
    out = {}
    m = re.search(r'<title>([\s\S]*?)</title>', html)
    if m: out['title'] = m.group(1).strip()
    scripts = re.findall(r'<script[^>]*>([\s\S]*?)</script>', html)
    out['scripts'] = [x[:300000] for x in scripts if ('question' in x or '\\' in x or 'correct' in x) and 'gtag' not in x]
    i = html.find('class="question-component'); j = html.find('pdf-promo', i)
    block = html[i:j if j > 0 else i + 400000] if i >= 0 else html
    block = re.sub(r'<svg[\s\S]*?</svg>', svg_to_tex, block)
    block = re.sub(r'<(style|picture)[\s\S]*?</\1>', '', block)
    out['html'] = re.sub(r'\s+', ' ', block)[:200000]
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
        if (TEST and subject != 'mathematics') or (ONLY and subject != ONLY): continue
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
                        if len(SAMPLES) < 6: SAMPLES.append(html)
                        rec = {'subject': subject, 'chapter': slug, 'n': links.index(url) + 1, 'url': url}
                        rec.update(extract(html))
                        lines.append(json.dumps(rec, ensure_ascii=False)); seen.add(url)
                time.sleep(PAUSE)
            save(path, lines)  # save after every chapter
            total += len(todo)
with gzip.open('examside-sample-raw.html.gz', 'wt', encoding='utf-8') as f: f.write('\n<!-- PAGE -->\n'.join(SAMPLES))
print('Done. Fetched %d new pages. Upload the examside-*.jsonl.gz files to the edtech Drive folder.' % total)
