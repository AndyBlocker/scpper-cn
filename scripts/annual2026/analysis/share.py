"""个人分享图用的数据：投过票的作品字数、发布当天就 +1 的高分作品、各项的全站名次。由 gen_annual2026.py 调用。"""
import os
import sys
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa


def han_counts():
    """每篇作品正文的汉字数（去掉代码后的文字）"""
    out = {}
    for f in ('works_text', 'read_text'):
        t = pd.read_csv(os.path.join(DS, f'{f}.csv.gz'), usecols=['page_id', 'txt'])
        out.update(zip(t.page_id.astype(int), t.txt.fillna('').str.count(r'[\u4e00-\u9fff]').astype(int)))
    return out


def rank(s):
    """从多到少的名次，并列取靠前的"""
    return s.rank(method='min', ascending=False).astype(int).to_dict()


def share_extras(p, votes, days, posts, edits, ref_row, start, end):
    """votes：今年非匿名、方向不为 0 的票；days / posts / edits：每人的数量。返回 {uid: {read, rk}} 和各项人数"""
    pi = p.set_index('page_id')
    han = han_counts()
    x = votes[votes.page_id.isin(pi.index[pi.work & ~pi.is_deleted])].drop_duplicates(['uid', 'page_id'])
    g = x.assign(h=x.page_id.map(han).fillna(0).astype(int)).groupby('uid').agg(n=('page_id', 'size'), han=('h', 'sum'))

    # 投票只有 UTC 日期，发布时间也换成 UTC 日再比
    o = pi[pi.work & pi.original & ~pi.is_deleted & (pi.pub_local >= start) & (pi.pub_local < end)]
    day = (o.pub_local - pd.Timedelta(hours=8)).dt.normalize()
    e = x[(x.dir > 0) & x.page_id.isin(o.index)]
    own = np.array([u in o.creators[i] for u, i in zip(e.uid, e.page_id)], dtype=bool)
    e = e[(e.d <= e.page_id.map(day)).to_numpy() & ~own]
    e = e.assign(r=e.page_id.map(o.rating)).sort_values(['uid', 'r', 'page_id'], ascending=[True, False, True])
    early = {u: [dict(rating=int(r), **ref_row(i)) for i, r in zip(q.page_id.head(3), q.r)] for u, q in e.groupby('uid')}
    n_early = e.groupby('uid').size()

    groups = dict(votes=votes.groupby('uid').size(), posts=posts, edits=edits, days=days, han=g.han[g.han > 0])
    ranks = {k: rank(s) for k, s in groups.items()}
    out = {}
    for u in set().union(*[set(s.index) for s in groups.values()]):
        d = dict(rk={k: ranks[k][u] for k in groups if u in ranks[k]})
        if u in g.index and g.han[u] > 0:
            d['read'] = dict(n=int(g.n[u]), han=int(g.han[u]))
            if u in early:
                d['read'].update(early=early[u], nEarly=int(n_early[u]))
        out[int(u)] = d
    size = {k: int(len(s)) for k, s in groups.items()}
    print('share', size, 'early', len(early), 'han p50', int(g.han.median()))
    works = {int(i): int(k) for i, k in rank(o[o['cat'] != 'other'].rating).items()}  # 和全站的原创总数用同一批作品
    return out, size, works, han
