"""Interface strings: inst/extdata/content/ui.tsv has one column per interface language.

    python3 dev/i18n/ui.py set strings.tsv      add or replace strings (lines: key<TAB>en<TAB>pt<TAB>zh<TAB>es...,
                                                 in the column order of ui.tsv; an empty cell keeps the old text)
    python3 dev/i18n/ui.py drop key1 key2 ...    remove strings
    python3 dev/i18n/ui.py check                 every cell filled, the same {placeholders} as English

New keys go after the last key sharing their prefix (the text before the last dot)."""
import os, re, sys
UI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'inst', 'extdata', 'content', 'ui.tsv')


def load():
    lines = open(UI, encoding='utf-8').read().rstrip('\n').split('\n')
    head = lines[0].split('\t')
    return head, [(l.split('\t') + [''] * len(head))[:len(head)] for l in lines[1:]]


def save(head, rows):
    open(UI, 'w', encoding='utf-8').write('\n'.join(['\t'.join(head)] + ['\t'.join(r) for r in rows]) + '\n')


def check(head, rows):
    ph = lambda s: sorted(re.findall(r'\{\w+\}', s))
    bad = []
    for r in rows:
        for lg, s in zip(head[1:], r[1:]):
            if not s.strip(): bad.append('%s %s: empty' % (r[0], lg))
            elif ph(s) != ph(r[1]): bad.append('%s %s: placeholders %s vs %s' % (r[0], lg, ph(s), ph(r[1])))
    return bad


def main():
    head, rows = load()
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'check'
    if cmd == 'set':
        for l in open(sys.argv[2], encoding='utf-8').read().split('\n'):
            if not l.strip() or l.startswith('#'): continue
            v = (l.split('\t') + [''] * len(head))[:len(head)]
            keys = [r[0] for r in rows]
            if v[0] in keys:
                i = keys.index(v[0]); rows[i] = [n if n else o for n, o in zip(v, rows[i])]
            else:
                pre = v[0].rsplit('.', 1)[0]
                idx = max([i for i, k in enumerate(keys) if k.rsplit('.', 1)[0] == pre or k.startswith(pre + '.')] or [len(rows) - 1])
                rows.insert(idx + 1, v)
        save(head, rows)
    elif cmd == 'drop':
        rows = [r for r in rows if r[0] not in sys.argv[2:]]; save(head, rows)
    bad = check(head, rows)
    print('%d strings, %d languages, %d problems' % (len(rows), len(head) - 1, len(bad)))
    for b in bad[:40]: print('  ' + b)
    sys.exit(1 if bad and cmd == 'check' else 0)


if __name__ == '__main__':
    main()
