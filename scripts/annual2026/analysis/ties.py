"""个人页的三项长期关系：第一次投票的作品、多年都在 +1 的作者、发布当天就来 +1 的读者。由 gen_annual2026.py 调用。"""
import os
import sys
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

MIN_YEARS = 3  # 至少在几个年份里 +1 过
MIN_DAY_ONE = 3  # 至少有几篇是发布当天来的
ROWS = 5


def tie_extras(p, v, users, ref_row, person, has_wid, img, start, end):
    """v：全历史的票；users：今年有活动的人。返回 {uid: {first, loyal, dayOne}}"""
    pi = p.set_index('page_id')
    out = {}
    put = lambda u, k, x: out.setdefault(int(u), {}).__setitem__(k, x)
    a = v[~v.anon & (v.dir != 0) & (v.d < end)].assign(uid=lambda d: d.who.astype(int))

    # 第一次投票那天投过的页面。票只有日期，同一天的都算；落在旧票补记日的，真实时间可能更早
    f = a[a.d == a.groupby('uid').d.transform('min')].drop_duplicates(['uid', 'page_id'])
    pop = f.page_id.value_counts()
    f = f[f.uid.isin(users)]
    size = f.groupby('uid').size()
    f = f[f.page_id.isin(pi.index[~pi.is_deleted])]
    f = f[[u not in pi.creators[i] for u, i in zip(f.uid, f.page_id)]]
    f = f.assign(w=f.page_id.map(pi.work), r=f.page_id.map(pi.rating).fillna(0)).sort_values(['uid', 'w', 'r', 'page_id'], ascending=[True, False, False, True])
    for u, g in f.groupby('uid'):
        d = g.d.iloc[0]
        top = [dict(rating=int(r), same=int(pop[i]) - 1, **({'img': img[i]} if i in img else {}), **ref_row(i)) for i, r in zip(g.page_id.head(4), g.r)]
        put(u, 'first', dict(year=int(d.year), pages=int(size[u]), top=top, **({'approx': True} if d in VOTE_DUMP_DAYS else {})))

    # 每年给同一位作者 +1 了几篇；补记日的票不知道是哪一年投的，不算
    x = a[(a.dir > 0) & a.uid.isin(users) & a.page_id.isin(pi.index[pi.work & ~pi.is_deleted]) & ~a.d.isin(VOTE_DUMP_DAYS)]
    x = x.sort_values('d').drop_duplicates(['uid', 'page_id'])
    x = x.assign(c=x.page_id.map(pi.creators), y=x.d.dt.year).explode('c').dropna(subset=['c'])
    x['c'] = x.c.astype(int)
    x = x[(x.c != x.uid) & x.c.isin(has_wid)]
    y = x.groupby(['uid', 'c', 'y']).size().rename('n').reset_index()
    s = y.groupby(['uid', 'c']).agg(ys=('y', 'size'), last=('y', 'max'), n=('n', 'sum')).reset_index()
    s = s[(s.ys >= MIN_YEARS) & (s['last'] == start.year)].sort_values(['uid', 'ys', 'n', 'c'], ascending=[True, False, False, True])
    s = s[s.groupby('uid').cumcount() < ROWS]
    per = {k: [[int(q), int(n)] for q, n in zip(g.y, g.n)] for k, g in y.merge(s[['uid', 'c']], on=['uid', 'c']).groupby(['uid', 'c'])}
    for u, g in s.groupby('uid'):
        put(u, 'loyal', [dict(**person(c, n), years=per[(u, c)]) for c, n in zip(g.c, g.n)])

    # 发布当天就来 +1 的读者：发布时间换成 UTC 日，和票的日期比
    o = pi[pi.work & ~pi.is_deleted & (pi.pub_local >= start) & (pi.pub_local < end)].sort_values('pub_local')
    day = (o.pub_local - pd.Timedelta(hours=8)).dt.normalize()
    e = a[(a.dir > 0) & (a.d >= start - pd.Timedelta(days=1)) & a.page_id.isin(o.index)].drop_duplicates(['uid', 'page_id'])
    e = e[e.d <= e.page_id.map(day)]
    e = e.assign(c=e.page_id.map(o.creators)).explode('c').dropna(subset=['c'])
    e['c'] = e.c.astype(int)
    e = e[(e.c != e.uid) & e.uid.isin(has_wid)]
    n = e.groupby(['c', 'uid']).size().rename('n').reset_index()
    n = n[n.n >= MIN_DAY_ONE].sort_values(['c', 'n', 'uid'], ascending=[True, False, True])
    mine = o.creators.explode().dropna().astype(int)
    mine = mine.groupby(mine).apply(lambda q: list(q.index))
    hit = e.groupby(['c', 'uid']).page_id.agg(set)
    for c, g in n.groupby('c'):
        w = mine[c]
        put(c, 'dayOne', dict(works=[[pi.title[i], int(pi.wid[i])] for i in w], readers=[dict(**person(u, k), hits=[j for j, i in enumerate(w) if i in hit[(c, u)]]) for u, k in zip(g.uid.head(ROWS), g.n)]))
    print('ties', {k: sum(k in q for q in out.values()) for k in ('first', 'loyal', 'dayOne')}, 'approx', sum(bool(q.get('first', {}).get('approx')) for q in out.values()))
    return out
