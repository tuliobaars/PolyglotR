#!/usr/bin/env python3
"""Fetch word photos from openly licensed collections (PolyglotR).

For every word listed in inst/extdata/content/pictures.tsv that has no photo yet, search the
collections for its `query`, keep the best candidate whose licence allows reuse and cropping, crop it
to 4:3, resize it (400 x 300 JPEG by default) into inst/extdata/pictures/<id>.jpg and write its credit
(title, creator, licence, source) back to pictures.tsv. Then rebuild the curriculum (data-raw/build.R):
the picture exercises, flashcards and vocabulary lists use the photos, and the About page credits them.

Collections (searched in this order; the first one with a suitable photo wins):
  openverse   api.openverse.org: 800+ million CC-licensed and public-domain images (Flickr, Wikimedia,
              museums...). No key needed; a free key (OPENVERSE_CLIENT_ID / OPENVERSE_CLIENT_SECRET,
              see https://api.openverse.org/v1/#tag/auth) raises the anonymous rate limit.
  wikimedia   commons.wikimedia.org (no key).
  pexels      api.pexels.com, Pexels License (set PEXELS_API_KEY, free at pexels.com/api).
  pixabay     pixabay.com/api, Pixabay Content License (set PIXABAY_API_KEY, free at pixabay.com/api/docs).
Accepted licences: CC0, public domain, CC BY, CC BY-SA, Pexels and Pixabay licences. NC licences only with
--allow-nc (and the package then carries non-commercial photos); ND licences never (photos are cropped).
Unsplash is not used: its API terms require hotlinking, which an offline app cannot do.

Usage (from the package root; needs Python 3.8+ and Pillow: pip install pillow):
  python3 data-raw/fetch_pictures.py                       # every word without a photo
  python3 data-raw/fetch_pictures.py --only apple,bread    # some words
  python3 data-raw/fetch_pictures.py --only apple --refetch    # replace a photo
  python3 data-raw/fetch_pictures.py --review              # contact sheet: data-raw/.pictures-cache/review.html
  python3 data-raw/fetch_pictures.py --pick apple=3        # use candidate 3 of the review sheet instead
  python3 data-raw/fetch_pictures.py --own apple=~/me/apple.jpg --creator "Ana Lima"   # your own photo
  python3 data-raw/fetch_pictures.py --remove apple        # drop a photo (file and credit)
Options: --providers openverse,wikimedia,pexels,pixabay  --allow-nc  --size 400x300  --quality 70
         --contact you@example.org (sent in the User-Agent, as Wikimedia asks)  --delay 1.0  --dry-run
         --content DIR --pictures DIR (defaults: inst/extdata/content, inst/extdata/pictures)
Candidates of each search are cached in data-raw/.pictures-cache/ (not part of the package).
Always look at the review sheet: search engines do not know what a learner needs to see.
"""
import argparse, html, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COLS = ['id', 'query', 'file', 'title', 'creator', 'license', 'license_url', 'source_url', 'provider']
OK_LICENSES = ['cc0', 'pdm', 'by', 'by-sa', 'pexels', 'pixabay']
NC_LICENSES = ['by-nc', 'by-nc-sa']
LICENSE_URL = {'cc0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'pdm': 'https://creativecommons.org/publicdomain/mark/1.0/',
               'pexels': 'https://www.pexels.com/license/', 'pixabay': 'https://pixabay.com/service/license-summary/'}
API = {'openverse': os.environ.get('PG_OPENVERSE_API', 'https://api.openverse.org/v1'),
       'wikimedia': os.environ.get('PG_WIKIMEDIA_API', 'https://commons.wikimedia.org/w/api.php'),
       'pexels': os.environ.get('PG_PEXELS_API', 'https://api.pexels.com/v1'),
       'pixabay': os.environ.get('PG_PIXABAY_API', 'https://pixabay.com/api/')}
# titles that usually mean "not a plain photo of the thing"
AVOID = re.compile(r'\b(logo|icon|illustration|drawing|draw|clip ?art|cartoon|diagram|vector|svg|poster|stamp|coat of arms|flag|'
                   r'screenshot|painting|engraving|sketch|emoji|sign|label|text|chart|graph|map of|collage|album|cover|book cover|'
                   r'advert|advertisement|ad|meme|sticker|font)\b', re.I)


# ------------------------------------------------------------------------------ table
def read_table(path):
    head, rows, comments = None, [], []
    for line in open(path, encoding='utf-8').read().split('\n'):
        if not line.strip():
            continue
        if line.startswith('#'):
            comments.append(line); continue
        v = line.split('\t')
        if head is None:
            head = v; continue
        v += [''] * (len(head) - len(v))
        rows.append(dict(zip(head, v)))
    for c in COLS:
        if c not in (head or []):
            (head or []).append(c)
    return comments, head or list(COLS), rows


def write_table(path, comments, head, rows):
    clean = lambda s: re.sub(r'[\t\r\n]+', ' ', str(s or '')).strip()
    out = comments + ['\t'.join(head)] + ['\t'.join(clean(r.get(c, '')) for c in head) for r in rows]
    tmp = path + '.tmp'
    open(tmp, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    os.replace(tmp, path)


# ------------------------------------------------------------------------------ http
class Http:
    def __init__(self, contact, delay):
        self.ua = 'PolyglotR-fetch-pictures/1.0 (language-learning app; %s) python-urllib' % (contact or 'contact: see the PolyglotR package')
        self.delay, self.last = delay, 0.0

    def get(self, url, headers=None, data=None, binary=False, tries=3):
        wait = self.delay - (time.time() - self.last)
        if wait > 0:
            time.sleep(wait)
        h = {'User-Agent': self.ua, 'Accept': '*/*' if binary else 'application/json'}
        h.update(headers or {})
        body = urllib.parse.urlencode(data).encode() if data else None
        for k in range(tries):
            self.last = time.time()
            try:
                with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=h), timeout=40) as r:
                    raw = r.read()
                return raw if binary else json.loads(raw.decode('utf-8'))
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503, 504) and k < tries - 1:
                    retry = e.headers.get('Retry-After')
                    time.sleep(min(120, float(retry)) if retry and retry.isdigit() else 5 * (k + 1))
                    continue
                raise
            except urllib.error.URLError:
                if k < tries - 1:
                    time.sleep(3 * (k + 1)); continue
                raise


# ------------------------------------------------------------------------------ providers
def cc_code(s):
    """'by-sa', 'CC BY-SA 4.0', 'cc-by-sa-4.0', 'Public domain', 'CC0' -> by-sa, pdm, cc0 ... ('' when unknown)."""
    s = (s or '').strip().lower().replace('_', '-')
    if not s:
        return ''
    if 'cc0' in s or s == 'cc-zero':
        return 'cc0'
    if s in ('pdm', 'pd') or 'public domain' in s or s.startswith('pd-'):
        return 'pdm'
    s = re.sub(r'^cc[\s-]*', '', s)
    s = re.sub(r'[\s-]*\d+(\.\d+)?([\s-]*[a-z]{2,3})?$', '', s)      # version and jurisdiction
    s = re.sub(r'\s+', '-', s)
    return s if re.match(r'^by(-nc)?(-sa|-nd)?$', s) else ''


def strip_html(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip()


def openverse_token(http):
    cid, sec = os.environ.get('OPENVERSE_CLIENT_ID'), os.environ.get('OPENVERSE_CLIENT_SECRET')
    if not (cid and sec):
        return None
    r = http.get(API['openverse'] + '/auth_tokens/token/', data={'grant_type': 'client_credentials', 'client_id': cid, 'client_secret': sec})
    return r.get('access_token')


def search_openverse(http, q, allow_nc, n, token=None):
    lic = OK_LICENSES[:4] + (NC_LICENSES if allow_nc else [])
    params = {'q': q, 'license': ','.join(lic), 'extension': 'jpg,jpeg,png', 'mature': 'false', 'page_size': str(n)}
    if not allow_nc:
        params['license_type'] = 'commercial,modification'
    r = http.get(API['openverse'] + '/images/?' + urllib.parse.urlencode(params), headers={'Authorization': 'Bearer ' + token} if token else None)
    out = []
    for x in r.get('results', []):
        lic = cc_code(x.get('license'))
        out.append({'provider': 'openverse/' + (x.get('source') or x.get('provider') or ''), 'title': x.get('title') or '', 'creator': x.get('creator') or '',
                    'license': lic, 'license_url': x.get('license_url') or LICENSE_URL.get(lic, ''), 'source_url': x.get('foreign_landing_url') or '',
                    'image': x.get('url') or '', 'thumb': x.get('thumbnail') or '', 'width': x.get('width') or 0, 'height': x.get('height') or 0})
    return out


def search_wikimedia(http, q, allow_nc, n, token=None):
    params = {'action': 'query', 'format': 'json', 'formatversion': '2', 'generator': 'search', 'gsrsearch': q + ' filetype:bitmap',
              'gsrnamespace': '6', 'gsrlimit': str(n), 'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': '800',
              'iiextmetadatafilter': 'License|LicenseShortName|LicenseUrl|Artist|ObjectName'}
    r = http.get(API['wikimedia'] + '?' + urllib.parse.urlencode(params))
    pages = sorted((r.get('query') or {}).get('pages', []), key=lambda p: p.get('index', 0))
    out = []
    for p in pages:
        ii = (p.get('imageinfo') or [{}])[0]
        if ii.get('mime') not in ('image/jpeg', 'image/png'):
            continue
        md = ii.get('extmetadata') or {}
        val = lambda k: (md.get(k) or {}).get('value', '')
        lic = cc_code(val('License')) or cc_code(val('LicenseShortName'))
        title = strip_html(val('ObjectName')) or re.sub(r'^File:|\.\w+$', '', p.get('title', ''))
        out.append({'provider': 'wikimedia', 'title': title, 'creator': strip_html(val('Artist')), 'license': lic,
                    'license_url': val('LicenseUrl') or LICENSE_URL.get(lic, ''), 'source_url': ii.get('descriptionurl') or '',
                    'image': ii.get('url') or '', 'thumb': ii.get('thumburl') or '', 'width': ii.get('width') or 0, 'height': ii.get('height') or 0})
    return out


def search_pexels(http, q, allow_nc, n, token=None):
    key = os.environ.get('PEXELS_API_KEY')
    if not key:
        return []
    r = http.get(API['pexels'] + '/search?' + urllib.parse.urlencode({'query': q, 'per_page': str(n), 'orientation': 'landscape'}), headers={'Authorization': key})
    return [{'provider': 'pexels', 'title': x.get('alt') or '', 'creator': x.get('photographer') or '', 'license': 'pexels', 'license_url': LICENSE_URL['pexels'],
             'source_url': x.get('url') or '', 'image': (x.get('src') or {}).get('large') or '', 'thumb': (x.get('src') or {}).get('medium') or '',
             'width': x.get('width') or 0, 'height': x.get('height') or 0} for x in r.get('photos', [])]


def search_pixabay(http, q, allow_nc, n, token=None):
    key = os.environ.get('PIXABAY_API_KEY')
    if not key:
        return []
    r = http.get(API['pixabay'] + '?' + urllib.parse.urlencode({'key': key, 'q': q, 'image_type': 'photo', 'orientation': 'horizontal', 'safesearch': 'true', 'per_page': str(max(3, n))}))
    return [{'provider': 'pixabay', 'title': x.get('tags') or '', 'creator': x.get('user') or '', 'license': 'pixabay', 'license_url': LICENSE_URL['pixabay'],
             'source_url': x.get('pageURL') or '', 'image': x.get('largeImageURL') or '', 'thumb': x.get('webformatURL') or '',
             'width': x.get('imageWidth') or 0, 'height': x.get('imageHeight') or 0} for x in r.get('hits', [])]


SEARCH = {'openverse': search_openverse, 'wikimedia': search_wikimedia, 'pexels': search_pexels, 'pixabay': search_pixabay}


def acceptable(c, allow_nc):
    lic = c['license']
    if lic not in OK_LICENSES + (NC_LICENSES if allow_nc else []):
        return False
    if lic in ('by', 'by-sa', 'by-nc', 'by-nc-sa') and not (c['creator'] and c['source_url']):
        return False                                    # attribution is impossible without them
    return bool(c['image'] or c['thumb'])


def score(c, q, rank):
    """Higher is better: relevance order, title words, landscape and big enough, no drawings or logos."""
    s = -0.15 * rank
    title = (c['title'] or '').lower()
    words = [w for w in re.findall(r'[a-z]+', q.lower()) if len(w) > 2 and w not in ('the', 'and', 'with', 'for')]
    s += 0.6 * sum(1 for w in words if w in title)
    if AVOID.search(title):
        s -= 3
    w, h = c.get('width') or 0, c.get('height') or 0
    if w and h:
        r = w / h
        s += 1 if 1.15 <= r <= 1.8 else 0.3 if 0.95 <= r < 1.15 else -0.8
        if w < 400 or h < 300:
            s -= 4
    return s


# ------------------------------------------------------------------------------ images
def process(raw, size, quality):
    from PIL import Image, ImageOps
    im = Image.open(io.BytesIO(raw))
    im = ImageOps.exif_transpose(im).convert('RGB')
    W, H = size
    w, h = im.size
    if w < W * 0.6 or h < H * 0.6:
        raise ValueError('too small (%dx%d)' % (w, h))
    target = W / H
    if w / h > target:                                  # too wide: keep the centre
        nw = int(round(h * target)); box = ((w - nw) // 2, 0, (w - nw) // 2 + nw, h)
    else:                                               # too tall: keep a little above the centre (faces, tops)
        nh = int(round(w / target)); top = int((h - nh) * 0.4); box = (0, top, w, top + nh)
    im = im.crop(box).resize((W, H), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=quality, optimize=True, progressive=True)
    return out.getvalue()


def download(http, c, size, quality):
    last = None
    for url in [u for u in (c['thumb'], c['image']) if u]:
        try:
            return process(http.get(url, binary=True), size, quality)
        except Exception as e:                          # too small thumbnail, broken file...: try the original
            last = e
    raise last or ValueError('no image url')


# ------------------------------------------------------------------------------ main
def main(argv=None):
    ap = argparse.ArgumentParser(description='Fetch openly licensed word photos for PolyglotR (see the top of this file).')
    ap.add_argument('--content', default=os.path.join(ROOT, 'inst', 'extdata', 'content'))
    ap.add_argument('--pictures', default=os.path.join(ROOT, 'inst', 'extdata', 'pictures'))
    ap.add_argument('--cache', default=os.path.join(ROOT, 'data-raw', '.pictures-cache'))
    ap.add_argument('--only', default='', help='comma-separated word ids')
    ap.add_argument('--refetch', action='store_true', help='replace photos that already exist')
    ap.add_argument('--providers', default='openverse,wikimedia,pexels,pixabay')
    ap.add_argument('--allow-nc', action='store_true', help='also accept non-commercial (NC) licences')
    ap.add_argument('--size', default='400x300')
    ap.add_argument('--quality', type=int, default=70)
    ap.add_argument('--candidates', type=int, default=12)
    ap.add_argument('--contact', default=os.environ.get('PG_CONTACT', ''))
    ap.add_argument('--delay', type=float, default=1.0, help='seconds between requests')
    ap.add_argument('--review', action='store_true', help='write the review sheet and stop')
    ap.add_argument('--pick', default='', help='id=N[,id=N]: use candidate N (1-based) of the cached search')
    ap.add_argument('--own', default='', help='id=path: use your own photo (licence "own")')
    ap.add_argument('--creator', default='')
    ap.add_argument('--remove', default='', help='comma-separated word ids: delete their photo and credit')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    size = tuple(int(v) for v in a.size.lower().split('x'))
    table = os.path.join(a.content, 'pictures.tsv')
    comments, head, rows = read_table(table)
    by_id = {r['id']: r for r in rows}
    os.makedirs(a.pictures, exist_ok=True); os.makedirs(a.cache, exist_ok=True)
    cache_file = os.path.join(a.cache, 'candidates.json')
    cache = json.load(open(cache_file, encoding='utf-8')) if os.path.exists(cache_file) else {}
    http = Http(a.contact, a.delay)
    changed = 0

    def save_photo(r, data, c):
        nonlocal changed
        name = r['id'] + '.jpg'
        if not a.dry_run:
            open(os.path.join(a.pictures, name), 'wb').write(data)
        r.update(file=name, title=c['title'][:200], creator=c['creator'][:200], license=c['license'], license_url=c['license_url'],
                 source_url=c['source_url'], provider=c['provider'])
        changed += 1

    def unknown(ids):
        bad = [i for i in ids if i not in by_id]
        if bad:
            sys.exit('not in pictures.tsv: ' + ', '.join(bad))

    if a.remove:
        ids = [i.strip() for i in a.remove.split(',') if i.strip()]; unknown(ids)
        for i in ids:
            r = by_id[i]
            p = os.path.join(a.pictures, r['file']) if r['file'] else ''
            if p and os.path.exists(p) and not a.dry_run:
                os.remove(p)
            for c in COLS[2:]:
                r[c] = ''
            changed += 1
    elif a.own:
        i, path = a.own.split('=', 1); unknown([i])
        data = process(open(os.path.expanduser(path), 'rb').read(), size, a.quality)
        save_photo(by_id[i], data, {'title': '', 'creator': a.creator, 'license': 'own', 'license_url': '', 'source_url': '', 'provider': 'own'})
    elif a.pick:
        for kv in a.pick.split(','):
            i, n = kv.split('='); unknown([i])
            cands = cache.get(i, {}).get('candidates', [])
            if not 1 <= int(n) <= len(cands):
                sys.exit('%s: no candidate %s (run the script once for this word, then --review)' % (i, n))
            c = cands[int(n) - 1]
            save_photo(by_id[i], download(http, c, size, a.quality), c)
            print('%-16s candidate %s: %s' % (i, n, c['source_url']))
    elif not a.review:
        only = [i.strip() for i in a.only.split(',') if i.strip()]; unknown(only)
        providers = [p for p in a.providers.split(',') if p in SEARCH]
        token = openverse_token(http) if 'openverse' in providers else None
        todo = [r for r in rows if r.get('query') and (not only or r['id'] in only) and
                (a.refetch or not r.get('file') or not os.path.exists(os.path.join(a.pictures, r['file'])))]
        print('%d word(s) to illustrate with %s' % (len(todo), ', '.join(providers)))
        for r in todo:
            q, found, cands = r['query'], False, []
            for p in providers:
                try:
                    got = SEARCH[p](http, q, a.allow_nc, a.candidates, token)
                except Exception as e:
                    print('  %-16s %s search failed: %s' % (r['id'], p, e)); continue
                ranked = sorted([c for c in got if acceptable(c, a.allow_nc)], key=lambda c: -score(c, q, got.index(c)))
                cands += ranked
                for c in ranked[:4]:
                    try:
                        data = download(http, c, size, a.quality)
                    except Exception as e:
                        print('  %-16s skipped %s (%s)' % (r['id'], c['source_url'], e)); continue
                    save_photo(r, data, c); found = True
                    print('%-16s %-22s %-8s %s' % (r['id'], c['provider'][:22], c['license'], c['source_url'])); break
                if found:
                    break
            cache[r['id']] = {'query': q, 'candidates': cands[:24]}
            if not found:
                print('%-16s no suitable photo for "%s" (try another query in pictures.tsv, --allow-nc or --own)' % (r['id'], q))
            if not a.dry_run:
                write_table(table, comments, head, rows)           # progress is kept if the run stops
                json.dump(cache, open(cache_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    if changed and not a.dry_run:
        write_table(table, comments, head, rows)
    if not a.dry_run:
        json.dump(cache, open(cache_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        review(rows, cache, a.pictures, os.path.join(a.cache, 'review.html'))
    have = sum(1 for r in rows if r.get('file') and os.path.exists(os.path.join(a.pictures, r['file'])))
    print('%d of %d words have a photo. Review: %s. Then rebuild: Rscript data-raw/build.R' % (have, len(rows), os.path.join(a.cache, 'review.html')))
    return 0


def review(rows, cache, pic_dir, out):
    """A contact sheet: each word's photo and the other candidates (click-free: their number goes to --pick)."""
    esc = html.escape
    parts = ['<!doctype html><meta charset="utf-8"><title>PolyglotR photos</title><style>body{font:14px system-ui;margin:24px}'
             '.w{display:grid;grid-template-columns:220px 1fr;gap:16px;padding:12px 0;border-top:1px solid #ddd}'
             '.c{display:flex;gap:8px;flex-wrap:wrap}.c figure{margin:0;width:132px;font-size:11px}.c img{width:132px;height:99px;object-fit:cover;border-radius:6px}'
             '.m img{width:200px;height:150px;object-fit:cover;border-radius:8px;outline:3px solid #4f46e5}small{color:#666}</style>'
             '<h1>Word photos</h1><p>Replace a photo with <code>python3 data-raw/fetch_pictures.py --pick id=N</code>, change the query in '
             'pictures.tsv and <code>--refetch</code>, or use <code>--own id=path</code>.</p>']
    for r in rows:
        mine = os.path.join(pic_dir, r.get('file') or '')
        img = '<img src="file://%s">' % esc(os.path.abspath(mine)) if r.get('file') and os.path.exists(mine) else '<div>(no photo)</div>'
        cands = cache.get(r['id'], {}).get('candidates', [])
        figs = ''.join('<figure><img loading="lazy" src="%s"><figcaption>%d · %s · %s</figcaption></figure>' % (
            esc(c.get('thumb') or c.get('image')), k + 1, esc(c['license']), esc(c['provider'])) for k, c in enumerate(cands[:12]))
        parts.append('<div class="w"><div class="m"><strong>%s</strong><br><small>%s</small><br>%s<br><small>%s · %s</small></div><div class="c">%s</div></div>' % (
            esc(r['id']), esc(r.get('query', '')), img, esc(r.get('creator', '')), esc(r.get('license', '')), figs))
    open(out, 'w', encoding='utf-8').write('\n'.join(parts))


if __name__ == '__main__':
    sys.exit(main())
