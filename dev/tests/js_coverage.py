"""JavaScript line coverage of the front-end (srcjs/js/*.js), from V8's precise coverage:

  * the browser tests (PG_JS_COVERAGE=<dir> python3 dev/tests/e2e_html.py, e2e_shiny.py) record the
    coverage of the assembled script (inst/standalone/polyglotr.html or inst/app/www/polyglotr.js);
  * the Node tests (NODE_V8_COVERAGE=<dir>/node node dev/tests/test_engine.mjs, test_lessons.mjs)
    record the coverage of the engine and lesson files they load directly.

    python3 dev/tests/js_coverage.py <dir>

Offsets in the assembled script are mapped back to the source files; a line counts as covered when
the code it starts with ran (blank and comment-only lines are not counted). Union of all runs.
"""
import glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'srcjs', 'js')
files = sorted(glob.glob(os.path.join(SRC, '*.js')))
texts = {f: open(f, encoding='utf-8').read() for f in files}
bundle = open(os.path.join(ROOT, 'inst', 'app', 'www', 'polyglotr.js'), encoding='utf-8').read()

def u16(s):
    """UTF-16 length of a string (V8 offsets count UTF-16 code units)."""
    return len(s.encode('utf-16-le')) // 2

# where each source file sits in the assembled script, in UTF-16 units
spans, cur = {}, 0
for f in files:
    i = bundle.find(texts[f], cur)
    if i < 0: sys.exit('assembled script is out of date: rebuild (data-raw/build.R) before measuring coverage')
    start = u16(bundle[:i]); spans[f] = (start, start + u16(texts[f])); cur = i + len(texts[f])
TOTAL = u16(bundle)

def paint(functions, size, shift=0):
    """covered[i] = 1 when the innermost V8 range holding UTF-16 unit i has a non-zero count."""
    cov = bytearray(size)
    ranges = [(r['startOffset'] - shift, r['endOffset'] - shift, r['count']) for fn in functions for r in fn['ranges']]
    ranges.sort(key=lambda r: -(r[1] - r[0]))                     # outer first, inner ranges paint over them
    for a, b, c in ranges:
        a, b = max(0, a), min(size, b)
        if b > a: cov[a:b] = (b'\x01' if c > 0 else b'\x00') * (b - a)
    return cov

def code_lines(text):
    """(line number, UTF-16 offset of its first non-blank character) of the lines holding code."""
    out, off, in_comment = [], 0, False
    for n, line in enumerate(text.split('\n'), 1):
        s = line.strip()
        if in_comment:
            if '*/' in s: in_comment = False
        elif s.startswith('/*') and '*/' not in s: in_comment = True
        elif s and not s.startswith(('//', '*', '/*')):
            lead = len(line) - len(line.lstrip())
            out.append((n, off + u16(line[:lead])))
        off += u16(line) + 1
    return out

covered = {f: set() for f in files}
def add_bundle(cov):
    for f, (a, b) in spans.items():
        for n, o in code_lines(texts[f]):
            if a + o < len(cov) and cov[a + o]: covered[f].add(n)
def add_file(f, cov):
    for n, o in code_lines(texts[f]):
        if o < len(cov) and cov[o]: covered[f].add(n)

d = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pgcov'
runs = []
for path in sorted(glob.glob(os.path.join(d, '*.json'))):                 # browser runs
    entries = json.load(open(path))
    # every snapshot of the app script (later snapshots only list the functions that ran since the previous one)
    big = [e for e in entries if e['url'].endswith(('polyglotr.html', 'polyglotr.js', '/index.html', '_photos.html')) and max((r['endOffset'] for fn in e['functions'] for r in fn['ranges']), default=0) <= TOTAL + 2]
    for e in big:
        shift = 1 if e['url'].endswith('.html') else 0                     # the inline <script> starts with a newline
        add_bundle(paint(e['functions'], TOTAL, shift))
    runs.append('%s (%d snapshots)' % (os.path.basename(path), len(big)))
for path in sorted(glob.glob(os.path.join(d, 'node', '*.json'))):         # Node runs
    for e in json.load(open(path)).get('result', []):
        url = e['url'].replace('file://', '')
        f = os.path.join(SRC, os.path.basename(url)) if os.path.basename(url) in [os.path.basename(x) for x in files] and '/srcjs/js/' in url else None
        if f: add_file(f, paint(e['functions'], u16(texts[f])))
    runs.append('node ' + os.path.basename(path))

tot_lines = tot_cov = 0
print('JavaScript line coverage (%s)' % ', '.join(runs[:6]) + (' ...' if len(runs) > 6 else ''))
print('  %-20s %6s %6s %7s' % ('file', 'lines', 'run', 'cover'))
for f in files:
    n = len(code_lines(texts[f])); c = len(covered[f])
    tot_lines += n; tot_cov += c
    print('  %-20s %6d %6d %6.1f%%' % (os.path.basename(f), n, c, 100 * c / max(1, n)))
print('\nJS COVERAGE: %.1f%% (%d of %d lines)' % (100 * tot_cov / tot_lines, tot_cov, tot_lines))
