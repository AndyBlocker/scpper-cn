"""关键词分析第零步：逐篇找人名和专名，写到 OUT/kw_names.txt，给 kw_tokens.py 当词典用。要先于 kw_tokens.py 跑。

全站统计找不到只在一两篇里反复出现的名字，jieba 又认识“里尔”“塔斯”这类短译名，“瓦里塔斯”就会被切成两半。
做法：在一篇里取少见的二字串，只要一侧的邻字有 85% 以上是同一个字就扩进来，扩到两侧都不固定为止；再按用字筛选：
- 音译：全是音译用字，且拆开后没有常用词
- 人名：姓 + 两个字，或复姓 + 一到三个字
- 其他：它的某个组成词在全站大多只出现在它里面（诗寇蒂、超天酱）
"""
import sys
import os
import collections
import multiprocessing as mp
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa
from kw_tokens import NP, CHARS as C, chunks, load_clean, grow, trim

TR, SUR, AMB = (set(C[k]) for k in ('音译', '姓', '慎认'))
SUR2, TITLE = set(C['复姓'].split()), C['称谓'].split()
COUNT = '一二两三四五六七八九十几这那每某该此各多数第'   # 前面常是这些字的，是量词加名词（一张海报、该项测试），不是人名
RARE, MIN = 150, 4      # 二字串最多出现在多少篇里才算少见；一篇里至少出现几次


def bigrams(t):
    """相邻两个汉字编码成一个整数，返回（编码，次数）"""
    a = np.frombuffer(t.encode('utf-16-le', 'replace'), dtype=np.uint16).astype(np.uint32)
    h = (a >= 0x4e00) & (a <= 0x9fff)
    return np.unique(((a[:-1] << 16) | a[1:])[h[:-1] & h[1:]], return_counts=True)


def b2s(x):
    return chr(int(x) >> 16) + chr(int(x) & 0xffff)


def s2b(s):
    return (ord(s[0]) << 16) | ord(s[1])


def _bi(ts):
    return [bigrams(t) for t in ts]


def _grow(rows):
    out = {}
    for i, t, xs in rows:
        for w, k in {grow(t, b2s(x), MIN) for x in xs}:
            w = strip(w)
            if k >= MIN and 3 <= len(w) <= 8 and sum(t.count(q + w) for q in COUNT) < .3 * k:
                out[i, w] = max(k, out.get((i, w), 0))   # “诗寇蒂”和“诗寇蒂的”剥完是同一个词，不能加两次
    return [(i, w, k) for (i, w), k in out.items()]


def _parts(cs):
    """（c，拆开后的常用程度，拆开后各词里的二字串）"""
    import jieba
    return [(c, max((jieba.dt.FREQ.get(p, 0) for p in jieba.cut(c, HMM=False) if len(p) >= 2), default=0),
             [p[i:i + 2] for p in jieba.cut(c) if len(p) >= 2 for i in range(len(p) - 1)]) for c in cs]


def strip(c):
    """去掉两头的虚词和称谓：姚媞的 → 姚媞，海莱博士 → 海莱"""
    while True:
        k = c
        for t in TITLE:
            if len(c) - len(t) >= 2:
                c = c[:-len(t)] if c.endswith(t) else c[len(t):] if c.startswith(t) else c
        c = trim(c)
        if c == k:
            return c


def main():
    import jieba
    jieba.setLogLevel(60)
    jieba.initialize()
    F = jieba.dt.FREQ
    d = pd.concat([load_clean('works'), load_clean('read')]).drop_duplicates('page_id')
    txt = [t[:300000] for t in d.clean]
    with mp.Pool(NP) as pool:
        bi = sum(pool.map(_bi, chunks(txt, NP * 4)), [])
        u, inv = np.unique(np.concatenate([x for x, _ in bi]), return_inverse=True)
        df = np.bincount(inv)
        tot = np.bincount(inv, weights=np.concatenate([k for _, k in bi]))
        rows = []
        for i, (x, k) in enumerate(bi):
            s = x[k >= MIN]
            s = s[df[np.searchsorted(u, s)] <= RARE]
            if len(s):
                rows.append((i, txt[i], s))
        r = sum(pool.map(_grow, chunks(rows, NP * 8), chunksize=1), [])
        n = collections.Counter()
        for i, c, k in r:
            n[c] += k
        parts = {c: (f, ps) for x in pool.map(_parts, chunks(sorted(n), NP * 4)) for c, f, ps in x}

    ps = sorted({p for _, x in parts.values() for p in x})
    seen = dict(zip(ps, tot[np.searchsorted(u, np.array([s2b(p) for p in ps], dtype=u.dtype))]))

    def share(c):
        """组成词在全站的出现里，有多大比例是在 c 里面"""
        return max((n[c] / seen[p] for p in parts[c][1]), default=0)

    def kind(c):
        if F.get(c) or any(x < '\u4e00' or x > '\u9fff' for x in c):
            return None
        if all(x in TR for x in c):
            return None if parts[c][0] >= 400 or c[0] == '于' or c[-1] in '地里' and F.get(c[:-1]) else '音译'
        two = c[:2] in SUR2 and len(c) <= 5
        if two or len(c) == 3 and c[0] in SUR:
            g = c[2:] if two else c[1:]
            alone = not two and tot[np.searchsorted(u, np.array(s2b(g), dtype=u.dtype))] > 3 * n[c]   # 后两个字多半单独出现
            if two or g in TITLE or not (F.get(c[:2], 0) >= 300 or c[0] in AMB and (F.get(g) or alone)):
                return '人名'
        return '其他' if len(c) <= 6 and share(c) >= .6 else None
    out = {c: k for c, k in ((c, kind(c)) for c in n) if k}
    # 同一篇里“周衡听、周衡站、周衡摸”并存：名字是前两个字，后面是动作
    sib = collections.defaultdict(set)
    for i, c, _ in r:
        if out.get(c) == '人名' and len(c) == 3:
            sib[i, c[:2]].add(c)
    for x in sib.values():
        if len(x) >= 3:
            for c in x:
                out.pop(c, None)
    out = sorted((k, c) for c, k in out.items())
    open(os.path.join(OUT, 'kw_names.txt'), 'w', encoding='utf-8').write(''.join(f'{c}\t{k}\t{n[c]}\n' for k, c in out))
    print('names', collections.Counter(k for k, _ in out), 'KW_NAMES_DONE')


if __name__ == '__main__':
    main()
