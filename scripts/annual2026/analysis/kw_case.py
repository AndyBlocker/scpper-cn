"""分词时英文统一成了大写，展示时换回原文里最常见的写法（DEEPSEEK → DeepSeek，GOC 仍是 GOC）。由 gen_annual2026.py 调用。"""
import collections
import os
import re
import pandas as pd
from common import *  # noqa

LATIN = re.compile(r'[A-Za-z][A-Za-z0-9]*')
WORD = re.compile(r'[A-Za-zÀ-ɏ][A-Za-z0-9À-ɏ]*')  # 含重音字母的整词：Appétit 在分词时被切成了 APP 和 TIT


def _keys(x, out):
    if isinstance(x, str):
        if LATIN.fullmatch(x) and x == x.upper(): out.add(x)
    elif isinstance(x, dict):
        for v in x.values(): _keys(v, out)
    elif isinstance(x, (list, tuple)):
        for v in x: _keys(v, out)


def _swap(x, m):
    if isinstance(x, str): return m.get(x, x)
    if isinstance(x, dict): return {k: _swap(v, m) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        y = [_swap(v, m) for v in x]
        if not all(isinstance(v, list) and v and isinstance(v[0], str) for v in y): return y
        seen = set()  # 同一个词的两块碎片只留排在前面的
        return [v for v in y if v[0].isascii() or not (v[0] in seen or seen.add(v[0]))]
    return x


def restore(*objs):
    keys = set()
    for o in objs: _keys(o, keys)
    cnt = {k: collections.Counter() for k in keys}
    for f, col in (('works_text.csv.gz', 'txt'), ('posts_text.csv.gz', 'html')):
        t = pd.read_csv(os.path.join(DS, f), usecols=[col])[col].dropna()
        if col == 'html': t = t.str.replace(r'<[^>]+>', ' ', regex=True)
        for w, n in collections.Counter(w for x in t for w in WORD.findall(x)).items():
            for p in ([w] if w.isascii() else LATIN.findall(w)):
                if p.upper() in cnt: cnt[p.upper()][w] += n
    def pick(c):
        # 随手打字多半不分大小写：只要带大写的写法占到一成，就用其中最常见的
        up = {w: n for w, n in c.items() if w != w.lower()}
        return max(up if sum(up.values()) >= .1 * sum(c.values()) else c, key=c.get)
    m = {k: pick(c) for k, c in cnt.items() if c}
    print('kw accents', {k: v for k, v in m.items() if not v.isascii()})
    print('kw casing', len(keys), 'changed', sum(k != v for k, v in m.items()), {k: m.get(k) for k in ('DEEPSEEK', 'CROSSOVER', 'LYDGATE', 'GOC')})
    return [_swap(o, m) for o in objs]
