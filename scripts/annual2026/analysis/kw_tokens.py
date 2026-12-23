"""关键词分析第一步：清洗原文、发现新词、分词。输出 OUT/kw_{works,posts,read}.pkl。read 是今年有人投过票的旧作和译作，新词表与 works 相同。

作品：一篇一行，tokens 是词 → 次数。评论：一帖一行，tokens 是出现过的词（同一帖里重复不计）。
人名和专名取自 kw_names.py 的结果。分完词再查一遍：某个词在一篇里总是紧挨着同一个字、在全站多半也是这样，说明它只是半截词，换成完整的那个。
"""
import sys
import os
import re
import html
import math
import collections
import multiprocessing as mp
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

NP = min(40, os.cpu_count() or 8)
HAN = r'\u4e00-\u9fff'
SEG = re.compile(rf'[{HAN}]+')
_T, _S = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 't2s.txt'), encoding='utf-8').read().split('\n')[:2]
T2S = str.maketrans(_T, _S)  # 繁转简（逐字，取自 OpenCC TSCharacters）
_J = [ln for ln in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kw_join.txt'), encoding='utf-8') if not ln.startswith('#')]
ADD = {w for ln in _J if not ln.startswith('-') for w in ln.split()}            # 人工补的整词
CHARS = dict(ln.rstrip('\n').split(' ', 1) for ln in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kw_chars.txt'), encoding='utf-8') if not ln.startswith('#'))
HEAD, TAIL = (set(CHARS['虚词']) - set(x) for x in ('于之何无向里应不中非上下前后内外去来到当要会能可', '于之道来里中无可应何前后去会能要'))  # 这些字常是名字或术语的一部分，不剥
OK = {w for ln in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kw_ok.txt'), encoding='utf-8') if not ln.startswith('#') for w in ln.split() if not w.isascii()}
NOT_NAME = {w for ln in _J if ln.startswith('-') for w in ln.lstrip('-').split()}  # 自动找错的，不当词

HABIT = '感觉 觉得 其实 确实 可能 好像 应该 有点 不过 但是 然后 所以 反正 毕竟 果然 居然 竟然 简直 甚至 当然 显然 似乎 大概 或许 也许 一定 真的 非常 特别 十分 相当 超级 稍微 仍然 依旧 本来 原来 总之 总体 说实话 个人认为 我认为 我觉得 就是说 怎么说 话说 顺便 建议 希望 感谢 谢谢 抱歉 请问 哈哈 呜呜 嘿嘿 好耶 好好好 太棒了 不错 喜欢 有意思 有趣 没看懂 看不懂 某种意义上'.split()


def line_key(x):
    """比对模板用：长句忽略数字（“当前评分：149。本页面为章节页面……”），短行（“受访者：D-1234”）照原样"""
    return re.sub(r'\d+', '0', x) if len(x) > 15 else x


def clean_work(t, boiler=frozenset()):
    t = re.sub(r'\[\[.*?\]\]', '\n', str(t), flags=re.S)
    t = re.sub(r'https?://\S+', ' ', t)
    ls = [x for x in (ln.strip() for ln in t.split('\n')) if x and line_key(x) not in boiler]
    # 折叠块、标签页会把同一段导出两遍：出现过的长句，以及连着两行都出现过的短句，只留第一次
    out, seen, pairs = [], set(), set()
    for i, ln in enumerate(ls):
        prev, nxt = ls[i - 1] if i else None, ls[i + 1] if i + 1 < len(ls) else None
        if not (len(ln) > 30 and ln in seen or (prev, ln) in pairs or (ln, nxt) in pairs):
            out.append(ln)
        seen.add(ln)
        pairs.add((prev, ln))
    return '\n'.join(out).translate(T2S)


def strip_block(s, tag, cls):
    """去掉带指定 class 的块（引用、代码、名片），按标签配对找结尾。"""
    pat = re.compile(rf'<{tag}\b[^>]*{cls}[^>]*>', re.I)
    both = re.compile(rf'<(/?){tag}\b[^>]*>', re.I)
    while True:
        m = pat.search(s)
        if not m:
            return s
        depth, end = 1, len(s)
        for k in both.finditer(s, m.end()):
            depth += -1 if k.group(1) else 1
            if depth == 0:
                end = k.end()
                break
        s = s[:m.start()] + ' ' + s[end:]


def clean_post(h):
    h = str(h)
    h = strip_block(h, 'blockquote', '')
    h = strip_block(h, 'span', 'printuser')
    h = strip_block(h, 'div', 'code')
    h = re.sub(r'<(style|script|pre)\b.*?</\1>', ' ', h, flags=re.S | re.I)
    h = re.sub(r'<a\b[^>]*>\s*https?://.*?</a>', ' ', h, flags=re.S | re.I)
    h = re.sub(r'<br\s*/?>|</p>|</li>|</div>|<hr\s*/?>', '\n', h, flags=re.I)
    h = html.unescape(re.sub(r'<[^>]+>', '', h))
    return re.sub(r'https?://\S+', ' ', h).strip().translate(T2S)


def chunks(x, n):
    k = max(1, math.ceil(len(x) / n))
    return [x[i:i + k] for i in range(0, len(x), k)]


def _entropy(neigh):
    """邻字熵。邻字为 0 表示紧挨标点或段首段尾，每次都当作不同的邻字，否则独立成句的词会被压低。"""
    _, k = np.unique(neigh[neigh > 0], return_counts=True)
    e = int((neigh == 0).sum())
    n = k.sum() + e
    return float(-(k / n * np.log(k / n)).sum() + (e / n * np.log(n) if e else 0))


def discover(args):
    """凝固度（PMI）+ 左右邻字熵的新词发现，2–4 字。片段编码成 64 位整数后排序统计。"""
    txts, min_docs = args
    body = '\n'.join(txts)
    a = np.frombuffer(body.encode('utf-16-le', 'replace'), dtype=np.uint16).astype(np.uint64)
    doc = np.repeat(np.arange(len(txts)), [len(t.encode('utf-16-le', 'replace')) // 2 + 1 for t in txts])[:len(a)]
    a = np.where((a >= 0x4e00) & (a <= 0x9fff), a, 0)
    N = len(a)
    code, uniq = {1: a}, {}
    for n in range(1, 5):
        if n > 1:
            c = (code[n - 1][:N - n + 1] << np.uint64(16)) | a[n - 1:]
            code[n] = np.where((code[n - 1][:N - n + 1] > 0) & (a[n - 1:] > 0), c, 0)
        v = code[n][code[n] > 0]
        uniq[n] = np.unique(v, return_counts=True)
    tot = uniq[1][1].sum()

    def freq(n, x):
        u, k = uniq[n]
        return k[np.minimum(np.searchsorted(u, x), len(u) - 1)]
    out = {}
    for n in (2, 3, 4):
        u, k = uniq[n]
        m = k >= min_docs
        u, k = u[m], k[m]
        pmi = np.full(len(u), np.inf)
        for i in range(1, n):
            hi, lo = u >> np.uint64(16 * (n - i)), u & np.uint64((1 << (16 * (n - i))) - 1)
            pmi = np.minimum(pmi, np.log(k * tot / (freq(i, hi) * freq(n - i, lo).astype(float))))
        u = u[pmi > 4.5]
        pos = np.flatnonzero(np.isin(code[n], u))
        pos = pos[np.argsort(code[n][pos], kind='stable')]
        cs = code[n][pos]
        st = np.searchsorted(cs, u)
        en = np.searchsorted(cs, u, side='right')
        for g, i, j in zip(u, st, en):
            q = pos[i:j]
            dc = len(np.unique(doc[q]))
            if dc < min_docs:
                continue
            r = np.where(q + n < N, a[np.minimum(q + n, N - 1)], 0)
            lf = np.where(q > 0, a[np.maximum(q - 1, 0)], 0)
            if min(_entropy(lf), _entropy(r)) > 1.6:
                g = int(g)
                out[''.join(chr((g >> (16 * (n - 1 - x))) & 0xffff) for x in range(n))] = dc
    return out


def grow(t, w, least=3, share=.85, cap=10):
    """在 t 里把 w 往两边扩，直到两侧的邻字都不固定。返回（扩出来的串，它的次数）"""
    while True:
        side, n = ({}, {}), 0
        i = t.find(w)
        while i >= 0:
            n += 1
            j = i + len(w)
            for s, c in ((0, t[i - 1] if i else ''), (1, t[j:j + 1])):
                if '\u4e00' <= c <= '\u9fff':
                    side[s][c] = side[s].get(c, 0) + 1
            i = t.find(w, j)
        k, c, s = max((k, c, s) for s in (0, 1) for c, k in (side[s] or {'': 0}).items())
        if n < least or len(w) >= cap or k < share * n:
            return w, n
        w = w + c if s else c + w


def trim(c):
    """去掉两头的虚词"""
    while len(c) > 2 and c[-1] in TAIL:
        c = c[:-1]
    while len(c) > 2 and c[0] in HEAD:
        c = c[1:]
    return c


def halves(t, toks):
    """toks 里哪些词在 t 中总是某个更长的串的一截：词 → （更长的串，次数）；还有出现满 3 次的词各出现多少次。
    只多出虚词的（亲爱的、小心翼翼地）不算半截"""
    cnt = {w: t.count(w) for w in toks if not w.isascii()}
    cnt = {w: k for w, k in cnt.items() if k >= 3}
    out = {}
    for w, k in cnt.items():
        c = trim(grow(t, w)[0])
        if c not in (w, w + '地', w + '得') and w in c:
            out[w] = (c, k)
    return out, cnt


def init(words):
    global pseg
    import jieba
    import jieba.posseg as pseg_
    jieba.setLogLevel(60)
    for w, f, tag in words:
        jieba.add_word(w, f, tag)
    pseg = pseg_


def cut(t):
    out = []
    for w in pseg.cut(t):
        s, f = w.word.strip(), w.flag
        if len(s) < 2 or not (f[0] in 'nvaijlxzst' or f == 'eng'):
            continue
        if not re.fullmatch(rf"[{HAN}A-Za-z0-9\-\+·]+", s) or re.fullmatch(r'[\d\-\+·]+', s):
            continue
        out.append((s.upper() if s.isascii() else s, f))
    return out


def tok_works(ts):
    toks = [collections.Counter(w for w, _ in cut(t)) for t in ts]
    return toks, collections.Counter(x for t in ts[:200] for x in cut(t[:3000])), [halves(t, k) for t, k in zip(ts, toks)]


def tok_posts(ts):
    fl = collections.Counter()
    out = []
    for t in ts:
        c = cut(t)
        fl.update(c)
        out.append(sorted({w for w, _ in c}))
    return out, fl, []


def _cw(a):
    return [clean_work(t, a[1]) for t in a[0]]


def _cp(ts):
    return [clean_post(t) for t in ts]


def _hv(gs):
    return [halves(t, k) for t, k in gs]


def load_clean(kind):
    d = pd.read_csv(os.path.join(DS, f'{kind}_text.csv.gz'))
    df = collections.Counter()       # 十几篇里都有的整行是模板
    for t in d.txt:
        df.update({line_key(x.strip()) for x in str(t).split('\n') if len(x.strip()) >= 2})
    boiler = frozenset(x for x, k in df.items() if k >= 12)
    with mp.Pool(NP) as pool:
        d['clean'] = sum(pool.map(_cw, [(x, boiler) for x in chunks(list(d.txt), NP * 2)]), [])
    return d


def find_halves(hv):
    """全站出现里六成以上都是半截的词 → 包着它的完整的词（至少两篇里都是，或一篇里 4 次以上）"""
    part, tot, whole = collections.Counter(), collections.Counter(), collections.defaultdict(collections.Counter)
    docs = collections.Counter()
    for h, cnt in hv:
        tot.update(cnt)
        for w, (c, k) in h.items():
            part[w] += k
            whole[w][c] += k
            docs[w, c] += 1
    return {w: {c for c, k in whole[w].items() if len(c) <= 8 and c not in NOT_NAME and (docs[w, c] > 1 or k >= 4)} for w, k in part.items() if k >= .6 * tot[w]}, docs


def mend(t, h, text, bad):
    """t 是词 → 次数。半截词换成完整的词。独立出现的、找不到完整的词的，照旧留着；只有音译的残片（利亚、沃夫）不留"""
    add = {}
    for w in t.keys() & bad.keys():
        left, rest = t[w], text
        for c in sorted(bad[w], key=lambda c: (-len(c), c)):   # 先长后短，数过的挖掉，短的不重复数
            k = rest.count(c)
            if k:
                rest = rest.replace(c, '\n')
            if k > t.get(c, 0):          # 本来就切对的那些没有占用 w 的次数
                add[c] = max(add.get(c, 0), k)
                left -= k - t.get(c, 0)
        if left <= 0 or w in h and all(x in CHARS['音译'] for x in w):
            del t[w]
        else:
            t[w] = left
    for c, k in add.items():
        t[c] = max(t.get(c, 0), k)
    return add


def main(kind):
    import time
    t0 = time.time()

    def log(*x):
        print(f'[{kind} {time.time() - t0:.0f}s]', *x, flush=True)
    if kind in ('works', 'read'):
        src = d = load_clean(kind)
        if kind == 'read':
            src = pd.read_csv(os.path.join(DS, 'works_text.csv.gz'))
            src = src[src.y == Y].assign(clean=lambda x: [clean_work(t) for t in x.txt])
        sample, min_docs = [t[:6000] for t in src.clean[src.y == Y]], 12
    else:
        d = pd.read_csv(os.path.join(DS, 'posts_text.csv.gz'), parse_dates=['ts_local'])
        with mp.Pool(NP) as pool:
            d['clean'] = sum(pool.map(_cp, chunks(list(d.html), NP * 4)), [])
        d = d[d.clean.str.len() > 0].reset_index(drop=True)
        sample, min_docs = list(d.clean[d.ts_local >= f'{Y}-01-01']), 25
    log('cleaned', len(d), 'chars', int(d.clean.str.len().sum()))
    new = discover((sample, min_docs))
    import jieba
    jieba.setLogLevel(60)
    jieba.initialize()
    new = {g: k for g, k in new.items() if not jieba.dt.FREQ.get(g)}
    pd.DataFrame(sorted(new.items(), key=lambda x: -x[1]), columns=['w', 'docs']).to_csv(os.path.join(OUT, f'kw_new_{kind}.csv'), index=False)
    names = [ln.split('\t')[0] for ln in open(os.path.join(OUT, 'kw_names.txt'), encoding='utf-8')]
    names = [w for w in names if w not in NOT_NAME] + [w for w in ADD if not jieba.dt.FREQ.get(w)]
    new = {g: k for g, k in new.items() if g not in names and g not in NOT_NAME}
    # 审过的词也登记进词典。两字的人名不在词典里时靠模型逐句猜，同一个名字会时对时错，次数偏少
    ok = [w for w in OK if (jieba.dt.FREQ.get(w) or 0) < 200 and w not in new and w not in names]
    log('new words', len(new), 'names', len(names), 'ok', len(ok))
    fn, cap = (tok_works, 500000) if kind != 'posts' else (tok_posts, 20000)
    with mp.Pool(NP, initializer=init, initargs=([(g, 200, None if jieba.dt.FREQ.get(g) else 'x') for g in ok] + [(g, 200, 'x') for g in new] + [(g, 2000, 'xn') for g in names],)) as pool:
        r = pool.map(fn, chunks([t[:cap] for t in d.clean], NP * 8), chunksize=1)
    d['tok'] = sum((x[0] for x in r), [])
    flags = collections.Counter()
    for x in r:
        flags.update(x[1])
    if kind != 'posts':
        hv = sum((x[2] for x in r), [])
        bad, docs = find_halves(hv)
        for t, (h, _), text in zip(d.tok, hv, d.clean):
            for c in mend(t, h, text[:cap], bad):
                flags[c, 'xn'] += 1
    else:                            # 评论按人合起来看，只看今年的；半截词直接去掉
        cur = d[d.ts_local >= f'{Y}-01-01']
        gs = [('\n'.join(g.clean), sorted({w for t in g.tok for w in t})) for _, g in cur.groupby('author_wid')]
        with mp.Pool(NP) as pool:
            hv = sum(pool.map(_hv, chunks(gs, NP * 8), chunksize=1), [])
        bad, docs = find_halves(hv)
        own = {u: h.keys() & bad.keys() for (u, _), (h, _) in zip(cur.groupby('author_wid'), hv)}
        d['tok'] = [[w for w in t if w not in own.get(u, ())] if y else t for t, u, y in zip(d.tok, d.author_wid, d.ts_local >= f'{Y}-01-01')]
    log('half words', len(bad))
    pd.DataFrame([(w, c, k) for (w, c), k in docs.most_common() if w in bad], columns=['w', 'inside', 'docs']).to_csv(os.path.join(OUT, f'kw_half_{kind}.csv'), index=False)
    d['len'] = d.clean.str.len()
    if kind == 'posts':
        d['hab'] = [[h for h in HABIT if h in t] for t in d.clean]
    cols = ['page_id', 'y', 'orig', 'len', 'tok'] if kind != 'posts' else ['post_id', 'author_wid', 'ts_local', 'thread_page_id', 'len', 'tok', 'hab']
    d[cols].to_pickle(os.path.join(OUT, f'kw_{kind}.pkl'))
    pd.to_pickle(flags, os.path.join(OUT, f'kw_flags_{kind}.pkl'))
    log('KW_TOKENS_DONE')


if __name__ == '__main__':
    main(sys.argv[1])
