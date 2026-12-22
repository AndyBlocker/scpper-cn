"""关键词分析：全站作品、全站评论、个人作品、个人评论。要先跑 kw_tokens.py works 和 posts。

输出 OUT/kw_site.json、OUT/kw_user.json。
- 全站作品：有多少篇在站原创写到这个词；各类别的词 = 该类别比其它类别更常用的词（对数几率差的 z 值）
- 全站评论：有多少位发帖者提到；今年的词 = 提到它的人所占比例，至少是 2021–2025 各年平均的 2 倍
- 个人评论：至少 3 帖提到（不足 30 帖的人放宽到 2 帖），且比例至少是全站的 3 倍；个人作品：词频 × 逆文档频率，有原创只看原创
词表在同目录的 kw_*.txt。
"""
import sys
import os
import re
import json
import collections
import numpy as np
import pandas as pd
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
    return w in KEEP or pos.get(w, 'x') != 'x' or w not in NAME_ALL[0]


def dedupe(rows, n):
    """去掉互相包含的词（部门毁灭 / 毁灭），保留排在前面的"""
    out = []
    for r in rows:
        if any(r[0] in o[0] or o[0] in r[0] for o in out):
            continue
        out.append(r)
        if len(out) >= n:
            break
    return out


def zscore(x, n, y, m):
    return (np.log((x + .5) / (n - x + .5)) - np.log((y + .5) / (m - y + .5))) / np.sqrt(1 / (x + .5) + 1 / (y + .5))


def site_works(P):
    w = pd.read_pickle(os.path.join(OUT, 'kw_works.pkl'))
    w = w[w.page_id.isin(P.index) & (w.y == Y) & (w.orig == 1)].copy()
    pos = best_pos('works')
    w['cat'] = w.page_id.map(P.cat)
    n = len(w)
    df = collections.Counter(k for t in w.tok for k in t)
    ok = {k for k, x in df.items() if x >= 6 and usable(k, pos, 3)}
    # 单看名词；档案格式用词另列
    wall = [(k, x) for k, x in df.most_common(3000) if k in ok and k not in FORMAT and pos.get(k, 'x')[0] == 'n' and not k.isascii()]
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
    return dict(n=n, wall=[[k, int(x)] for k, x in dedupe(wall, 40)], cats=cats)


def people(d):
    s = collections.defaultdict(set)
    for u, t in zip(d.author_wid, d.tok):
        for w in t:
            s[w].add(u)
    return {w: len(x) for w, x in s.items()}, d.author_wid.nunique()


def site_posts(p):
    pos = best_pos('posts')
    ts = p.ts_local.astype(str)
    yy = ts.str[:4].astype(int)
    by = {y: people(p[yy == y]) for y in range(2021, Y + 1)}
    now, n = by[Y]
    rows = []
    for w, x in now.items():
        if x < 40 or w in SITE_SKIP or not post_ok(w, pos):
            continue
        base = np.mean([by[y][0].get(w, 0) / by[y][1] for y in range(2021, Y)])
        if x / n >= 2 * base:
            rows.append((w, x, x / n / max(base, 1e-6)))
    rows.sort(key=lambda r: (-r[1], r[0]))
    top = rows[0][0]
    cur = p[yy == Y]
    mm = ts[yy == Y].str[5:7].astype(int)
    months = []
    for m in range(1, 13):
        a, na = people(cur[mm == m])
        b, nb = people(cur[mm != m])
        r = [(w, x, zscore(x, na, b.get(w, 0), nb)) for w, x in a.items() if x >= 14 and w not in SITE_SKIP and post_ok(w, pos)]
        # 短词如果大多来自某个更长的词（部门、毁灭 ← 部门毁灭），只留长的
        r = [q for q in r if not any(q[0] in o[0] and q[0] != o[0] and o[1] >= .35 * q[1] for o in r)]
        r.sort(key=lambda q: (-q[2], q[0]))
        months.append([[w, int(x), round(float(z), 1)] for w, x, z in dedupe(r, 8)])
    return dict(people=n, posts=int(len(cur)), wall=[[w, int(x), round(float(q), 1)] for w, x, q in dedupe(rows, 45)],
                top=dict(word=top, n=int(now[top]), byYear=[[y, round(by[y][0].get(top, 0) / by[y][1], 4)] for y in range(2021, Y + 1)]), months=months)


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
        if len(rows) >= 5:
            res[int(u)] = dict(n=n, items=[[w, int(x)] for w, x, _ in dedupe(rows, 18)])
    return res


def user_works(P, wid):
    w = pd.read_pickle(os.path.join(OUT, 'kw_works.pkl'))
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
        if u in wid and len(rows) >= 5:
            res[int(wid[u])] = dict(n=len(ts), transl=not orig, items=[[k, int(x), int(c)] for k, x, c, _ in dedupe(rows, 18)])
    return res


if __name__ == '__main__':
    P = load_pages().set_index('page_id')
    U = pd.read_csv(os.path.join(DS, 'users.csv.gz'))
    wid = U.dropna(subset=['wid']).set_index('user_id').wid.astype(int).to_dict()
    NAME.update({str(x).upper(): 1 for x in U.name.dropna()})
    NAME_ALL[0] = '\n'.join(NAME)
    p = pd.read_pickle(os.path.join(OUT, 'kw_posts.pkl'))
    p['tok'] = [sorted({ALIAS.get(w, w) for w in t}) for t in p.tok]
    s = dict(works=site_works(P), posts=site_posts(p))
    json.dump(s, open(os.path.join(OUT, 'kw_site.json'), 'w'), ensure_ascii=False)
    a, b = user_posts(p), user_works(P, wid)
    json.dump({str(u): {k: v for k, v in (('posts', a.get(u)), ('works', b.get(u))) if v} for u in set(a) | set(b)},
              open(os.path.join(OUT, 'kw_user.json'), 'w'), ensure_ascii=False)
    print('site works', s['works']['n'], 'people', s['posts']['people'], 'users posts', len(a), 'works', len(b))
    print('KEYWORDS_DONE')
