"""关键词分析：全站作品、全站评论、个人作品、个人评论、个人阅读。要先跑 kw_tokens.py 的 works、posts、read。

输出 OUT/kw_site.json、OUT/kw_user.json。
- 全站作品：词在在站原创里一共出现多少次；各类别的词 = 该类别比其它类别更常用的词（对数几率差的 z 值）
- 全站评论：有多少条评论提到（同一条里重复只算一次）。今年的词 = 每条评论提到它的比例，至少是 2021–2025 各年平均的 2 倍
  按次数排时要防刷屏：至少 40 人提到，且提得最多的 5 个人合计不超过四成（工作人员的模板回帖就是这样去掉的）
- 个人评论：至少 3 条提到（不足 30 条的人放宽到 2 条），且比例至少是全站的 3 倍
- 个人作品：词频 × 逆文档频率，有原创只看原创
- 个人阅读：今年投过票、仍在站的作品。和“今年平均一张票投给的作品”相比，更常出现的词
词表在同目录的 kw_*.txt。
"""
import sys
import os
import re
import json
import collections
import numpy as np
import pandas as pd
import scipy.sparse as sp
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

HERE = os.path.dirname(os.path.abspath(__file__))


def words(name, exact=False):
    """exact=True 只读以 = 开头的行"""
    ls = [ln for ln in open(os.path.join(HERE, name), encoding='utf-8') if not ln.startswith('#') and ln.startswith('=') == exact]
    return {w for ln in ls for w in ln.lstrip('=').split()}


STOP = {w.upper() if w.isascii() else w for w in words('kw_stop.txt')}
FORMAT, KEEP, BLOCK, SITE_SKIP = words('kw_format.txt'), words('kw_keep.txt'), words('kw_block.txt'), words('kw_site_skip.txt')
BLOCK_RE = re.compile('|'.join(sorted((re.escape(b) for b in BLOCK if not b.isascii()), key=len, reverse=True)))
BLOCK_EXACT = {b for b in BLOCK if b.isascii()} | words('kw_block.txt', exact=True)
ASCII_POSTS = words('kw_ascii.txt')
OK = words('kw_ok.txt')
UNVETTED = collections.Counter()
CODE = re.compile(r'^(SCP|CN|JP|KO|EN|SITE|AREA|GOI|MTF|O5)?[-·+]?[A-Z]{0,4}[-·+]?\d+.*$')
ALIAS = {'部毁': '部门毁灭', '冬征': '冬季征文', '夏征': '夏季征文', '揭榜': '揭榜挑战', '基米': '哈基米', '抓虫': '捉虫', '部毁竞赛': '部门毁灭', '闲聊贴': '闲聊区'}
NAME = {}       # 全部用户名（大写）
NAME_ALL = ['']  # 拼成一个长串，用来判断某个词是不是某个用户名的一部分


def best_pos(kind):
    best = {}
    for (w, t), k in pd.read_pickle(os.path.join(OUT, f'kw_flags_{kind}.pkl')).items():
        if k > best.get(w, ('', 0))[1]:
            best[w] = (t, k)
    return {w: t for w, (t, _) in best.items()}


def usable(w, pos, min_ascii=2):
    if w in STOP or not 2 <= len(w) <= 12 or CODE.match(w):
        return False
    if BLOCK_RE.search(w) or w in BLOCK_EXACT:
        return False
    if w.isascii():
        return len(w) >= min_ascii
    t = pos.get(w, 'x')
    return w in KEEP or t[0] in 'nxilj' or t in ('vn', 'an')


def post_ok(w, pos):
    """评论里常提到别的用户：英文词只认白名单；词典外的新词如果是某个用户名的一部分，也不展示"""
    if w.isascii():
        return w in ASCII_POSTS and w not in STOP
    if not usable(w, pos) or w in NAME and w not in KEEP:
        return False
    return w in KEEP or pos.get(w, 'x') not in ('x', 'xn') or w not in NAME_ALL[0]


def splitter(pos):
    """自动发现的新词里混着“整个房间”“闭上眼睛”这类短语，会把“房间”“眼睛”的次数吃掉。
    词典外、又没有通过审词的，拆回词典词再计数；通过的（平行世界、记忆删除）保持独立。"""
    import jieba
    jieba.setLogLevel(60)
    jieba.initialize()
    out = {}
    for w, t in pos.items():
        if t == 'x' and not w.isascii() and w not in OK and w not in KEEP and w not in SITE_SKIP and w not in ALIAS and not jieba.dt.FREQ.get(w):
            out[w] = [k for k in jieba.cut(w, HMM=False) if len(k) >= 2]
    return out


def resplit(tok, m):
    """tok 是词 → 次数（作品）或词的列表（评论）"""
    if isinstance(tok, dict):
        hit = [w for w in tok if w in m]
        if hit:
            tok = collections.Counter(tok)
            for w in hit:
                c = tok.pop(w)
                for k in m[w]:
                    tok[k] += c
        return tok
    return sorted({k for w in tok for k in m.get(w, (w,))}) if any(w in m for w in tok) else tok


def load_works(kind='works'):
    w = pd.read_pickle(os.path.join(OUT, f'kw_{kind}.pkl'))
    m = splitter(best_pos(kind))
    w['tok'] = [resplit(t, m) for t in w.tok]
    return w


def dedupe(rows, n, vet=False):
    """去掉互相包含的词（部门毁灭 / 毁灭），保留排在前面的。vet：个人页只展示审过的中文词，没审过的记下来"""
    out = []
    for r in rows:
        if vet and not r[0].isascii() and r[0] not in OK:
            UNVETTED[r[0]] += 1
            continue
        if any(r[0] in o[0] or o[0] in r[0] for o in out):
            continue
        out.append(r)
        if len(out) >= n:
            break
    return out


def zscore(x, n, y, m):
    return (np.log((x + .5) / (n - x + .5)) - np.log((y + .5) / (m - y + .5))) / np.sqrt(1 / (x + .5) + 1 / (y + .5))


def site_works(P, w):
    w = w[w.page_id.isin(P.index) & (w.y == Y) & (w.orig == 1)].copy()
    pos = best_pos('works')
    w['cat'] = w.page_id.map(P.cat)
    n = len(w)
    df = collections.Counter(k for t in w.tok for k in t)
    tf = collections.Counter()
    for t in w.tok:
        tf.update(t)
    ok = {k for k, x in df.items() if x >= 6 and usable(k, pos, 3)}
    # 单看名词；档案格式用词另列
    wall = [(k, tf[k], x) for k, x in df.items() if x >= 60 and k in ok and k not in FORMAT and pos.get(k, 'x')[0] == 'n' and not k.isascii()]
    wall.sort(key=lambda r: (-r[1], r[0]))
    cats = []
    for c in ['scp', 'tale', 'goi', 'wanderers', 'art', 'article']:
        g = w[w.cat == c]
        a = collections.Counter(k for t in g.tok for k in t)
        au = collections.defaultdict(set)
        for pid, t in zip(g.page_id, g.tok):
            for k in t:
                au[k].update(P.creators.get(pid, ()))
        rows = [(k, x, zscore(x, len(g), df[k] - x, n - len(g))) for k, x in a.items()
                if k in ok and k not in FORMAT and not k.isascii() and x >= max(5, .04 * len(g)) and len(au[k]) >= 5]
        rows.sort(key=lambda r: (-r[2], r[0]))
        cats.append(dict(cat=c, n=len(g), words=[[k, int(x)] for k, x, _ in dedupe(rows, 12)]))
    return dict(n=n, wall=[[k, int(x), int(c)] for k, x, c in dedupe(wall, 40)], cats=cats)


def mentions(d):
    """词 → {发帖者: 条数}"""
    s = collections.defaultdict(collections.Counter)
    for u, t in zip(d.author_wid, d.tok):
        for w in t:
            s[w][u] += 1
    return s


def spread(c, ppl):
    """至少 ppl 人提到，且不是主要来自少数几个人"""
    return len(c) >= ppl and sum(x for _, x in c.most_common(5)) <= .4 * sum(c.values())


def site_posts(p):
    pos = best_pos('posts')
    ts = p.ts_local.astype(str)
    yy = ts.str[:4].astype(int)
    n = yy.value_counts()
    by = {y: collections.Counter(w for t in p.tok[yy == y] for w in t) for y in range(2021, Y + 1)}
    cur = p[yy == Y]
    now = mentions(cur)
    ok = {w for w in now if w not in SITE_SKIP and post_ok(w, pos)}
    rows = []
    for w in ok:
        if not spread(now[w], 40):
            continue
        x = by[Y][w]
        base = np.mean([by[y][w] / n[y] for y in range(2021, Y)])
        if x / n[Y] >= 2 * base:
            rows.append((w, x, len(now[w])))
    rows.sort(key=lambda r: (-r[1], r[0]))
    top, x, ppl = rows[0]
    mm = ts[yy == Y].str[5:7].astype(int)
    months = []
    for m in range(1, 13):
        a = mentions(cur[mm == m])
        na = int((mm == m).sum())
        r = [(w, sum(c.values()), len(c)) for w, c in a.items() if w in ok and len(c) >= 14]
        # 每条评论提到它的比例要明显高于其他月份，否则“点子”“翻译”这类月月都多的词会排在前面
        nb = len(cur) - na
        r = [(w, k, zscore(k, na, by[Y][w] - k, nb)) for w, k, _ in r if spread(a[w], 14) and k / na >= 1.8 * (by[Y][w] - k) / nb]
        # 短词如果大多来自某个更长的词（部门、毁灭 ← 部门毁灭），只留长的
        r = [q for q in r if not any(q[0] in o[0] and q[0] != o[0] and o[1] >= .35 * q[1] for o in r)]
        r.sort(key=lambda q: (-q[2], q[0]))
        months.append([[w, int(k), round(float(z), 1)] for w, k, z in dedupe(r, 8)])
    return dict(people=int(cur.author_wid.nunique()), posts=int(len(cur)), wall=[[w, int(k), int(c)] for w, k, c in dedupe(rows, 45)],
                top=dict(word=top, n=int(x), people=int(ppl), byYear=[[y, round(by[y][top] / int(n[y]), 5)] for y in range(2021, Y + 1)]), months=months)


def user_posts(p):
    pos = best_pos('posts')
    ref = p[p.ts_local.astype(str) >= f'{Y - 1}-01-01']
    df = collections.Counter(w for t in ref.tok for w in t)
    res = {}
    for u, g in ref[ref.ts_local.astype(str) >= f'{Y}-01-01'].groupby('author_wid'):
        toks = {tuple(t) for t in g.tok if t}  # 内容相同的模板帖只算一次
        n = len(toks)
        c = collections.Counter(w for t in toks for w in t)
        rows = []
        need = 2 if n < 30 else 3
        for w, x in c.items():
            if x < need or not post_ok(w, pos):
                continue
            lift = (x / n) / ((df[w] - x + .5) / (len(ref) - n + 1))
            if lift >= 3:
                rows.append((w, x, x * np.log(lift)))
        rows.sort(key=lambda r: (-r[2], r[0]))
        items = [[w, int(x)] for w, x, _ in dedupe(rows, 18, vet=True)]
        if len(items) >= 5:
            res[int(u)] = dict(n=n, items=items)
    return res


def user_works(P, wid, w):
    w = w[w.page_id.isin(P.index)]
    pos = best_pos('works')
    df = collections.Counter(k for t in w.tok for k in t)
    by = collections.defaultdict(lambda: ([], []))
    cur = w[w.y == Y]
    for pid, o, t in zip(cur.page_id, cur.orig, cur.tok):
        for u in P.creators.get(pid, ()):
            by[u][0 if o else 1].append(t)
    res = {}
    for u, (orig, transl) in by.items():
        ts = orig or transl
        d = collections.Counter(k for t in ts for k in t)
        tot = collections.Counter()
        for t in ts:
            tot.update(t)
        rows = []
        for k, x in tot.items():
            if x < 3 or not usable(k, pos, 3):
                continue
            idf = np.log(len(w) / (df[k] - d[k] + 1))
            if idf >= 1.8:
                rows.append((k, x, d[k], sum(np.log1p(t[k]) for t in ts if k in t) * idf))
        rows.sort(key=lambda r: (-r[3], r[0]))
        items = [[k, int(x), int(c)] for k, x, c, _ in dedupe(rows, 18, vet=True)] if u in wid else []
        if len(items) >= 5:
            res[int(wid[u])] = dict(n=len(ts), transl=not orig, items=items)
    return res


def user_reads(P, wid, works, n_words=18):
    """今年投过票的在站作品 → 每人的词。用户×作品 乘 作品×词，稀疏矩阵一次算完。"""
    w = pd.concat([x[['page_id', 'tok']] for x in (works, load_works('read'))])
    w = w[w.page_id.isin(P.index)].drop_duplicates('page_id')
    pos = {**best_pos('read'), **best_pos('works')}
    df = collections.Counter(k for t in w.tok for k in t)
    vocab = sorted(k for k, x in df.items() if 8 <= x <= .5 * len(w) and not k.isascii() and k not in FORMAT and usable(k, pos))
    vi = {k: i for i, k in enumerate(vocab)}
    v = load_votes()
    v = v[(v.d >= f'{Y}-01-01') & (v.dir != 0) & ~v.anon]
    v = v[v.page_id.isin(set(w.page_id))][['who', 'page_id']].drop_duplicates()
    v['uid'] = v.who.astype(int)
    v = v[v.uid.isin(wid)]
    pages = pd.Index(sorted(v.page_id.unique()))
    tok = w.set_index('page_id').tok.reindex(pages)
    ri, ci, x = [], [], []
    for i, t in enumerate(tok):
        for k, c in t.items():
            j = vi.get(k)
            if j is not None:
                ri.append(i)
                ci.append(j)
                x.append(c)
    C = sp.csr_matrix((np.array(x, dtype=np.int32), (ri, ci)), shape=(len(pages), len(vocab)))
    B = (C > 0).astype(np.int32)
    pv = np.bincount(pages.get_indexer(v.page_id), minlength=len(pages))
    base = np.asarray(B.T @ pv).ravel() / pv.sum()      # 平均一张票投给的作品里，写到这个词的比例
    users = np.array(sorted(v.uid.unique()))
    M = sp.csr_matrix((np.ones(len(v), dtype=np.int32), (np.searchsorted(users, v.uid), pages.get_indexer(v.page_id))), shape=(len(users), len(pages)))
    size = np.asarray(M.sum(1)).ravel()
    res = {}
    for a in range(0, len(users), 500):
        D_, T_ = (M[a:a + 500] @ B).tocsr(), (M[a:a + 500] @ C).tocsr()
        D_.sort_indices()
        T_.sort_indices()
        for r in range(D_.shape[0]):
            n = int(size[a + r])
            j, d, t = D_.indices[D_.indptr[r]:D_.indptr[r + 1]], D_.data[D_.indptr[r]:D_.indptr[r + 1]], T_.data[T_.indptr[r]:T_.indptr[r + 1]]
            need = 1 if n < 5 else 2 if n < 20 else 3
            exp = n * base[j]
            keep = (d >= need) & (t >= 3) & (d >= 1.15 * exp)
            j, d, t, exp = j[keep], d[keep], t[keep], exp[keep]
            # 对数似然比：比预期多出多少，同时看绝对数量；篇数少时再看在篇内出现得多不多
            s = d * np.log(d / exp) - (d - exp)
            s = s * np.log1p(t / d)
            o = np.lexsort((j, -s))[:n_words * 4]
            rows = dedupe([(vocab[j[q]], int(t[q]), int(d[q])) for q in o], n_words, vet=True)
            if len(rows) >= 5:
                res[int(wid[users[a + r]])] = dict(n=n, items=[list(q) for q in rows])
    return res


if __name__ == '__main__':
    P = load_pages().set_index('page_id')
    U = pd.read_csv(os.path.join(DS, 'users.csv.gz'))
    wid = U.dropna(subset=['wid']).set_index('user_id').wid.astype(int).to_dict()
    NAME.update({str(x).upper(): 1 for x in U.name.dropna()})
    NAME_ALL[0] = '\n'.join(NAME)
    p = pd.read_pickle(os.path.join(OUT, 'kw_posts.pkl'))
    m = splitter(best_pos('posts'))
    p['tok'] = [sorted({ALIAS.get(w, w) for w in resplit(t, m)}) for t in p.tok]
    works = load_works()
    s = dict(works=site_works(P, works), posts=site_posts(p))
    json.dump(s, open(os.path.join(OUT, 'kw_site.json'), 'w'), ensure_ascii=False)
    a, b, c = user_posts(p), user_works(P, wid, works), user_reads(P, wid, works)
    json.dump({str(u): {k: v for k, v in (('posts', a.get(u)), ('works', b.get(u)), ('reads', c.get(u))) if v} for u in sorted(set(a) | set(b) | set(c))},
              open(os.path.join(OUT, 'kw_user.json'), 'w'), ensure_ascii=False)
    print('site works', s['works']['n'], 'people', s['posts']['people'], 'users posts', len(a), 'works', len(b), 'reads', len(c))
    open(os.path.join(OUT, 'kw_unvetted.txt'), 'w').write(' '.join(k for k, _ in UNVETTED.most_common()) + '\n')
    print('待审词', len(UNVETTED), '见 kw_unvetted.txt')
    print('KEYWORDS_DONE')
