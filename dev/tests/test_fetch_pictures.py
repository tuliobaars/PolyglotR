"""data-raw/fetch_pictures.py against local stand-ins of the Openverse, Wikimedia Commons, Pexels and
Pixabay APIs (no internet needed): search, licence filtering, ranking, cropping, credits, --pick,
--own, --remove, --review and the rate-limit retry.   python3 dev/tests/test_fetch_pictures.py"""
import http.server, io, json, os, shutil, sys, tempfile, threading, urllib.parse
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'data-raw'))
fails, passes = [], 0


def ok(cond, msg):
    global passes
    if cond: passes += 1
    else: fails.append(msg); print('FAIL', msg)


def jpeg(w, h, color):
    b = io.BytesIO(); Image.new('RGB', (w, h), color).save(b, 'JPEG'); return b.getvalue()


IMAGES = {'/img/apple-wide.jpg': jpeg(1200, 700, (200, 30, 30)), '/img/apple-logo.jpg': jpeg(800, 600, (0, 0, 0)),
          '/img/bread-tall.jpg': jpeg(600, 900, (180, 140, 60)), '/img/tiny.jpg': jpeg(120, 90, (1, 2, 3)),
          '/img/dog.jpg': jpeg(1024, 768, (90, 90, 90)), '/img/cat.jpg': jpeg(900, 600, (40, 40, 200))}
HITS = {'n429': 0, 'auth': 0, 'ua': set(), 'bearer': 0}


def ov(title, url, lic, creator='Ana', w=1200, h=700, source='flickr'):
    return {'title': title, 'url': url, 'thumbnail': url, 'license': lic, 'license_url': 'https://creativecommons.org/x', 'creator': creator,
            'foreign_landing_url': 'https://example.org/' + title.replace(' ', '_'), 'source': source, 'provider': source, 'width': w, 'height': h}


class Mock(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def send(self, code, body, ctype='application/json', headers=None):
        if not isinstance(body, bytes): body = json.dumps(body).encode()
        self.send_response(code); self.send_header('Content-Type', ctype)
        for k, v in (headers or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)

    def do_POST(self):
        HITS['auth'] += 1
        n = int(self.headers.get('Content-Length', 0)); form = urllib.parse.parse_qs(self.rfile.read(n).decode())
        ok(form.get('grant_type') == ['client_credentials'] and form.get('client_id') == ['cid'], 'openverse token request')
        self.send(200, {'access_token': 'tok', 'expires_in': 3600})

    def do_GET(self):
        HITS['ua'].add(self.headers.get('User-Agent', ''))
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        base = 'http://127.0.0.1:%d' % self.server.server_port
        if u.path in IMAGES: return self.send(200, IMAGES[u.path], 'image/jpeg')
        if u.path == '/ov/images/':
            if self.headers.get('Authorization') == 'Bearer tok': HITS['bearer'] += 1
            term = q['q'][0]
            ok('license_type' in q or 'by-nc' in q['license'][0], 'openverse asks for commercial + modification licences unless --allow-nc')
            if term == 'ratelimited' and HITS['n429'] == 0:
                HITS['n429'] += 1; return self.send(429, {'detail': 'slow down'}, headers={'Retry-After': '0'})
            res = {'red apple': [ov('apple logo vector', base + '/img/apple-logo.jpg', 'cc0'), ov('Red apple on a table', base + '/img/apple-wide.jpg', 'by'),
                                 ov('apple nd', base + '/img/apple-wide.jpg', 'by-nd')],
                   'loaf of bread': [ov('Bread NC', base + '/img/bread-tall.jpg', 'by-nc'), ov('tiny bread', base + '/img/tiny.jpg', 'cc0', w=120, h=90)],
                   'ratelimited': [ov('rate', base + '/img/dog.jpg', 'cc0')],
                   'dog': [ov('no author', base + '/img/dog.jpg', 'by', creator='')]}.get(term, [])
            return self.send(200, {'result_count': len(res), 'results': res})
        if u.path == '/wm':
            ok(q.get('generator') == ['search'] and 'filetype:bitmap' in q['gsrsearch'][0], 'wikimedia: file search')
            term = q['gsrsearch'][0].replace(' filetype:bitmap', '')
            pages = []
            if term == 'dog':
                pages = [{'title': 'File:Dog portrait.svg', 'index': 1, 'imageinfo': [{'mime': 'image/svg+xml', 'url': base + '/img/dog.jpg'}]},
                         {'title': 'File:Dog in park.jpg', 'index': 2, 'imageinfo': [{'mime': 'image/jpeg', 'url': base + '/img/dog.jpg', 'thumburl': base + '/img/dog.jpg',
                          'width': 1024, 'height': 768, 'descriptionurl': 'https://commons.example/File:Dog', 'extmetadata': {
                              'License': {'value': 'cc-by-sa-4.0'}, 'LicenseUrl': {'value': 'https://creativecommons.org/licenses/by-sa/4.0'},
                              'Artist': {'value': '<a href="//x">Jo &amp; Co</a>'}, 'ObjectName': {'value': 'Dog in a park'}}}]}]
            return self.send(200, {'query': {'pages': pages}} if pages else {'batchcomplete': True})
        if u.path == '/px/search':
            ok(self.headers.get('Authorization') == 'pxkey', 'pexels key header')
            return self.send(200, {'photos': [{'alt': 'Tabby cat', 'photographer': 'Lee', 'url': 'https://pexels.example/cat', 'width': 900, 'height': 600,
                                               'src': {'large': base + '/img/cat.jpg', 'medium': base + '/img/cat.jpg'}}]} if q['query'][0] == 'cat' else {'photos': []})
        if u.path == '/pb/':
            ok(q.get('key') == ['pbkey'] and q.get('safesearch') == ['true'], 'pixabay key and safe search')
            return self.send(200, {'hits': [{'tags': 'bread, loaf', 'user': 'baker', 'pageURL': 'https://pixabay.example/bread', 'largeImageURL': base + '/img/bread-tall.jpg',
                                             'webformatURL': base + '/img/bread-tall.jpg', 'imageWidth': 600, 'imageHeight': 900}]} if 'bread' in q['q'][0] else {'hits': []})
        self.send(404, {'detail': 'not found'})


def table(d):
    lines = [l for l in open(os.path.join(d, 'pictures.tsv'), encoding='utf-8').read().split('\n') if l and not l.startswith('#')]
    head = lines[0].split('\t')
    return {r[0]: dict(zip(head, r + [''] * (len(head) - len(r)))) for r in (l.split('\t') for l in lines[1:])}


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Mock)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d' % srv.server_port
    os.environ.update(PG_OPENVERSE_API=base + '/ov', PG_WIKIMEDIA_API=base + '/wm', PG_PEXELS_API=base + '/px', PG_PIXABAY_API=base + '/pb/')
    for k in ('OPENVERSE_CLIENT_ID', 'OPENVERSE_CLIENT_SECRET', 'PEXELS_API_KEY', 'PIXABAY_API_KEY'): os.environ.pop(k, None)
    import fetch_pictures as F
    tmp = tempfile.mkdtemp(prefix='pg-fetch-')
    content, pics, cache = os.path.join(tmp, 'content'), os.path.join(tmp, 'pictures'), os.path.join(tmp, 'cache')
    os.makedirs(content)
    open(os.path.join(content, 'pictures.tsv'), 'w', encoding='utf-8').write('\n'.join([
        '# test', '\t'.join(F.COLS), 'apple\tred apple', 'bread\tloaf of bread', 'dog\tdog', 'cat\tcat', 'rate\tratelimited', 'hello\t']) + '\n')
    args = ['--content', content, '--pictures', pics, '--cache', cache, '--delay', '0', '--contact', 'tests@example.org']

    # licence codes from every collection
    ok([F.cc_code(x) for x in ['by', 'BY-SA', 'cc-by-sa-3.0-de', 'CC BY 4.0', 'CC0', 'Public domain', 'pd', 'cc-by-nc-nd-4.0', 'GFDL', '']] ==
       ['by', 'by-sa', 'by-sa', 'by', 'cc0', 'pdm', 'pdm', 'by-nc-nd', '', ''], 'licence codes')

    # 1. Openverse + Wikimedia (no keys): the best acceptable photo of each word
    F.main(args)
    t = table(content)
    ok(t['apple']['file'] == 'apple.jpg' and t['apple']['license'] == 'by' and t['apple']['creator'] == 'Ana', 'apple: the titled photo beats the logo; ND is refused')
    ok(t['apple']['provider'] == 'openverse/flickr' and t['apple']['source_url'].startswith('https://example.org/Red_apple'), 'apple: credit and source')
    im = Image.open(os.path.join(pics, 'apple.jpg'))
    ok(im.size == (400, 300) and im.format == 'JPEG', 'photos are 400 x 300 JPEG')
    ok(t['bread']['file'] == '', 'bread: the NC photo is refused and the tiny one too (no key for Pixabay)')
    ok(t['dog']['provider'] == 'wikimedia' and t['dog']['license'] == 'by-sa' and t['dog']['creator'] == 'Jo & Co' and t['dog']['title'] == 'Dog in a park',
       'dog: Openverse has no author, so Wikimedia (HTML stripped, licence mapped)')
    ok(t['rate']['file'] == 'rate.jpg' and HITS['n429'] == 1, 'a 429 answer is retried')
    ok(t['cat']['file'] == '' and t['hello']['file'] == '', 'no result, no query: no photo')
    ok(any('tests@example.org' in ua for ua in HITS['ua']), 'the contact is in the User-Agent')
    ok(os.path.exists(os.path.join(cache, 'review.html')) and 'apple' in open(os.path.join(cache, 'review.html'), encoding='utf-8').read(), 'review sheet')
    cands = json.load(open(os.path.join(cache, 'candidates.json'), encoding='utf-8'))
    ok(len(cands['apple']['candidates']) == 2, 'candidates cached (ND excluded)')
    ok(open(os.path.join(content, 'pictures.tsv'), encoding='utf-8').read().startswith('# test\n'), 'comments kept')

    # 2. keys: Pexels and Pixabay, Openverse token; --allow-nc
    os.environ.update(PEXELS_API_KEY='pxkey', PIXABAY_API_KEY='pbkey', OPENVERSE_CLIENT_ID='cid', OPENVERSE_CLIENT_SECRET='sec')
    F.main(args + ['--only', 'cat,bread'])
    t = table(content)
    ok(t['cat']['provider'] == 'pexels' and t['cat']['license'] == 'pexels' and t['cat']['creator'] == 'Lee', 'cat from Pexels')
    ok(t['bread']['provider'] == 'pixabay' and t['bread']['license'] == 'pixabay', 'bread from Pixabay (portrait photo cropped)')
    ok(Image.open(os.path.join(pics, 'bread.jpg')).size == (400, 300), 'portrait cropped to 4:3')
    ok(HITS['auth'] == 1 and HITS['bearer'] >= 1, 'Openverse token used')
    F.main(args + ['--only', 'bread', '--refetch', '--allow-nc', '--providers', 'openverse'])
    ok(table(content)['bread']['license'] == 'by-nc', '--allow-nc accepts NC photos')

    # 3. --pick, --own, --remove, --size
    before = table(content)['apple']['title']
    F.main(args + ['--pick', 'apple=2'])
    ok(before != table(content)['apple']['title'], '--pick uses another candidate')
    own = os.path.join(tmp, 'mine.jpg'); open(own, 'wb').write(IMAGES['/img/dog.jpg'])
    F.main(args + ['--own', 'hello=' + own, '--creator', 'Me', '--size', '320x240'])
    t = table(content)
    ok(t['hello']['license'] == 'own' and t['hello']['creator'] == 'Me' and Image.open(os.path.join(pics, 'hello.jpg')).size == (320, 240), '--own and --size')
    F.main(args + ['--remove', 'hello'])
    ok(table(content)['hello']['file'] == '' and not os.path.exists(os.path.join(pics, 'hello.jpg')), '--remove')
    try:
        F.main(args + ['--only', 'unicorn']); ok(False, 'unknown id stops')
    except SystemExit as e:
        ok('unicorn' in str(e), 'unknown id stops')
    shutil.rmtree(tmp); srv.shutdown()
    print('fetch_pictures: %d passed, %d failed' % (passes, len(fails)))
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
