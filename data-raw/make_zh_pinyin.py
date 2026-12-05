"""Character -> pinyin table for Mandarin pronunciation feedback (inst/extdata/content/zh_pinyin.tsv).

The 4,000 most frequent Chinese characters (frequency: jieba's word-frequency dictionary, MIT)
plus every character used in the curriculum, each with its readings in tone-number pinyin
(most common reading first; tone 5 = neutral) from pypinyin (MIT licence, github.com/mozillazg/python-pinyin).

    pip install pypinyin jieba && python3 data-raw/make_zh_pinyin.py
"""
import csv, os, re, collections
import jieba, pypinyin
from pypinyin import Style

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'inst', 'extdata', 'content')
HAN = re.compile(r'[\u3400-\u9fff]')

freq = collections.Counter()
with open(os.path.join(os.path.dirname(jieba.__file__), 'dict.txt'), encoding='utf-8') as f:
    for line in f:
        parts = line.split()
        if len(parts) >= 2:
            for ch in parts[0]:
                if HAN.match(ch):
                    freq[ch] += int(parts[1])
top = [c for c, _ in freq.most_common(4000)]

used = set()
for fn in os.listdir(CONTENT):
    if fn.endswith('.tsv') and fn != 'zh_pinyin.tsv':
        with open(os.path.join(CONTENT, fn), encoding='utf-8') as f:
            used.update(HAN.findall(f.read()))
chars = top + sorted(used - set(top), key=lambda c: -freq.get(c, 0))

def readings(ch):
    r = pypinyin.pinyin(ch, style=Style.TONE3, heteronym=True, neutral_tone_with_five=True, v_to_u=False)[0]
    out = []
    for x in r:
        x = x.replace('ü', 'v')
        if not re.match(r'^[a-z]+[1-5]$', x):
            continue
        if x not in out:
            out.append(x)
    return out

rank = {c: i + 1 for i, c in enumerate(chars)}
with open(os.path.join(CONTENT, 'zh_pinyin.tsv'), 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, delimiter='\t', lineterminator='\n')
    w.writerow(['char', 'pinyin', 'rank'])
    n = 0
    for c in chars:
        rd = readings(c)
        if rd:
            w.writerow([c, ' '.join(rd[:4]), rank[c]]); n += 1
print('wrote', n, 'characters;', len(used), 'used in the curriculum')
