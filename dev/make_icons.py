"""App icons of the installable web app (inst/pwa/icons) from the PolyglotR logo (srcjs/js/40-fx.js).
   python3 dev/make_icons.py   (needs playwright + chromium)"""
import asyncio, os, re
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'inst', 'pwa', 'icons')
fx = open(os.path.join(ROOT, 'srcjs', 'js', '40-fx.js'), encoding='utf-8').read()
logo = re.search(r"logo: '(<svg.*?</svg>)'", fx).group(1)
# full-bleed square version (no rounded corners: the platform masks it) for maskable icons
square = logo.replace('rx="9"', 'rx="0"')
# maskable: full-bleed background, the speech bubbles scaled into the central safe zone (80% circle)
_rect = re.search(r'<rect[^>]*/>', square).group(0)
_head, _tail = square.split(_rect)
square = _head + _rect + '<g transform="translate(16 16) scale(.78) translate(-16 -16)">' + _tail.replace('</svg>', '</g></svg>')
def page(svg, size, pad):
    inner = size - 2 * pad
    bg = 'linear-gradient(135deg,#06B6D4,#6366F1 50%,#EC4899)' if pad else 'transparent'
    return f"""<html><body style="margin:0;background:{bg};width:{size}px;height:{size}px;display:grid;place-items:center">
    <div style="width:{inner}px;height:{inner}px">{svg.replace('<svg ', f'<svg width="{inner}" height="{inner}" ')}</div></body></html>"""
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, size, svg, pad, transparent in [('icon-192.png', 192, logo, 0, True), ('icon-512.png', 512, logo, 0, True),
                                                  ('icon-maskable-512.png', 512, square, 0, False), ('apple-touch-icon.png', 180, square, 0, False),
                                                  ('favicon-32.png', 32, logo, 0, True)]:
            pg = await b.new_page(viewport={'width': size, 'height': size})
            await pg.set_content(page(svg, size, pad))
            await pg.screenshot(path=os.path.join(OUT, name), omit_background=transparent)
            await pg.close()
        await b.close()
    open(os.path.join(OUT, 'icon.svg'), 'w', encoding='utf-8').write(logo.replace(' aria-hidden="true"', ' xmlns="http://www.w3.org/2000/svg"'))
    print('icons written to', OUT)
asyncio.run(main())
