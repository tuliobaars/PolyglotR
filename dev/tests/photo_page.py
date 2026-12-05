"""A copy of the standalone page in which every photographable word (pictures.tsv) has a photo, for the
browser tests of the photo features while the shipped copy has none. The "photos" are synthetic test
cards (a colour field and the English word): they are never shipped.
    python3 dev/tests/photo_page.py [out.html]"""
import base64, colorsys, hashlib, io, json, os, re, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'inst', 'standalone', 'polyglotr.html')
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def card(word, key):
    h = int(hashlib.md5(key.encode()).hexdigest()[:6], 16) / 0xffffff
    r, g, b = (int(255 * v) for v in colorsys.hls_to_rgb(h, 0.42, 0.55))
    im = Image.new('RGB', (400, 300), (r, g, b))
    d = ImageDraw.Draw(im)
    for k in range(0, 300, 6):                                   # a soft vertical gradient
        d.line([(0, k), (400, k)], fill=(min(255, r + k // 8), min(255, g + k // 8), min(255, b + k // 8)))
    d.ellipse([250, -60, 470, 160], fill=(min(255, r + 40), min(255, g + 40), min(255, b + 40)))
    try:
        f = ImageFont.truetype(FONT, 40 if len(word) < 12 else 28)
    except OSError:
        f = ImageFont.load_default()
    w = d.textlength(word, font=f) if hasattr(d, 'textlength') else 200
    d.text(((400 - w) / 2, 128), word, fill='white', font=f)
    d.text((12, 272), 'TEST IMAGE', fill=(255, 255, 255), font=ImageFont.truetype(FONT, 12) if os.path.exists(FONT) else None)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=70)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()


PICS = re.compile(r'<script type="application/json" id="polyglotr-pictures">.*?</script>', re.S)


def without_photos(out, src=SRC):
    """The standalone page without its embedded photos (what a copy with no photos looks like)."""
    open(out, 'w', encoding='utf-8').write(PICS.sub('', open(src, encoding='utf-8').read()))
    return out


def make(out, src=SRC):
    html = PICS.sub('', open(src, encoding='utf-8').read())
    m = re.search(r'(<script type="application/json" id="polyglotr-content">)(.*?)(</script>)', html, re.S)
    content = json.loads(m.group(2))
    rows = [l.split('\t') for l in open(os.path.join(ROOT, 'inst', 'extdata', 'content', 'pictures.tsv'), encoding='utf-8').read().split('\n')
            if l and not l.startswith('#')][1:]
    lex = content['lexicon']
    en = dict(zip(lex['id'], lex['en']))
    ids = [r[0] for r in rows if r[0] in en]
    content['pictures'] = {'id': ids, 'file': [i + '.jpg' for i in ids], 'title': ['Test card: ' + en[i] for i in ids],
                           'creator': ['PolyglotR tests'] * len(ids), 'license': ['cc0'] * len(ids), 'license_url': [''] * len(ids),
                           'source_url': ['https://example.org/test/' + i for i in ids], 'provider': ['test'] * len(ids)}
    pics = {i + '.jpg': card(en[i], i) for i in ids}
    body = json.dumps(content, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    extra = '<script type="application/json" id="polyglotr-pictures">' + json.dumps(pics) + '</script>'
    html = html[:m.start()] + m.group(1) + body + m.group(3) + extra + html[m.end():]
    open(out, 'w', encoding='utf-8').write(html)
    return len(ids)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dev', 'tests', '_photos.html')
    print(make(out), 'test photos ->', out)
