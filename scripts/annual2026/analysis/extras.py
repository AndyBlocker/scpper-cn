"""年度总结的补充数据：新人第一票、编号占用、字数与评分、整条回帖与表情、票数集中度；
个人：往年作品今年收到的 +1、第一票、隔了多久回来、回复最多的人。由 gen_annual2026.py 调用，单独运行只打印全站部分。
"""
import html
import os
import re
import sys
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa
from images import avatar_wall, custom_avatars

START = pd.Timestamp('2026-01-01')
SERIES = 4000  # 今年在填的 SCP-CN 编号段
# 字数分档（汉字数）；最近 30 天的作品分数还没稳定，不算
LEN_BINS = [(1000, '1,000 字以下'), (2000, '1,000–2,000 字'), (4000, '2,000–4,000 字'), (8000, '4,000–8,000 字'), (16000, '8,000–1.6 万字'), (None, '1.6 万字以上')]
WHOLE_SKIP = {'已编辑', '需要解密', '如题'}  # 模板或占位内容
EMOJI = re.compile('[\U0001F300-\U0001F3FA\U0001F400-\U0001F6FF\U0001F900-\U0001FAFF\u2600-\u26FF\u2764]')


def in_year(ts):
    return (ts >= START) & (ts < CUTOFF)


def spread_ok(g, min_people=40):
    """防刷屏：至少 min_people 人用过，且用得最多的 5 个人合计不超过四成"""
    c = g.author_wid.value_counts()
    return len(c) >= min_people and c.head(5).sum() / c.sum() <= 0.4


def han_count(s):
    return s.fillna('').str.count('[\u4e00-\u9fff]')


def first_votes(p, v, u):
    """今年新来的人第一次投票那天投过的页面（投票只记到日期，同一天的都算）"""
    fl = u.set_index('user_id').first_local
    x = v[in_year(v.d) & ~v.anon & (v.dir != 0)][['who', 'page_id', 'd']].copy()
    x['uid'] = x.who.astype(int)
    x = x[in_year(x.uid.map(fl))]
    x = x[x.d == x.uid.map(x.groupby('uid').d.min())]
    return x.drop_duplicates(['uid', 'page_id'])[['uid', 'page_id']]


def site_extras(p, v, f, u, ref_row):
    pi = p.set_index('page_id')
    live = set(p[~p.is_deleted].page_id)
    vn = v[in_year(v.d) & ~v.anon & (v.dir != 0)]
    out = {}

    # 新人第一票
    fv = first_votes(p, v, u)
    top = fv[fv.page_id.isin(live)].page_id.value_counts().head(5)
    per = vn[vn.page_id.isin(top.index)].groupby('page_id').dir.agg(n='size', down=lambda s: int((s < 0).sum()))
    out['firstVotes'] = dict(voters=int(fv.uid.nunique()), top=[
        dict(n=int(n), votes=int(per.n[i]), down=int(per.down[i]), **ref_row(i)) for i, n in top.items()])

    # 编号：今年占的、往年占的、空着的；同一个编号今年发过几次
    m = p.slug.str.extract(r'^scp-cn-(\d{4})$')[0]
    s = p[m.notna()].assign(no=m.dropna().astype(int))
    s = s[s.no.between(SERIES, SERIES + 999)]
    lv = s[~s.is_deleted]
    y = s[s.work & in_year(s.pub_local)].sort_values('pub_local')
    k = y.groupby('no').agg(n=('page_id', 'nunique'), last=('page_id', 'last'), live=('is_deleted', lambda d: int((~d).sum())))
    t = k.sort_values(['n'], ascending=False).iloc[0]
    out['slots'] = dict(start=SERIES, old=int((lv.pub_local < START).sum()), new=int((lv.pub_local >= START).sum()), empty=1000 - int(lv.no.nunique()),
                        used=len(k), reused=int((k.n >= 2).sum()),
                        top=dict(title=pi.title[t['last']], wid=int(pi.wid[t['last']]), n=int(t.n), live=int(t.live), lastLive=bool(not pi.is_deleted[t['last']])))
    print('live slots not flagged as work', int((~lv.work).sum()), 'dup live', int(lv.no.duplicated().sum()))

    # 字数
    w = pd.read_csv(os.path.join(DS, 'works_text.csv.gz'), usecols=['page_id', 'txt'])
    w['han'] = han_count(w.txt)
    n = p[p.work & ~p.is_deleted & in_year(p.pub_local)].merge(w[['page_id', 'han']], on='page_id')
    o = n[n.original]
    row = lambda r: dict(han=int(r.han), rating=int(r.rating), **ref_row(r.page_id))
    st = o[o.cat.isin(['scp', 'tale']) & (o.han > 0)]
    settled = st[st.pub_local < CUTOFF - pd.Timedelta(days=30)]
    lo, rows = 0, []
    for hi, lab in LEN_BINS:
        g = settled[(settled.han > lo) & (settled.han <= (hi or 10**9))]
        rows.append(dict(label=lab, n=len(g), median=float(g.rating.median())))
        lo = hi
    pop = st[st.rating >= 50].sort_values('src_len')  # 按源代码长度找最短的：正文只有几个字的作品，内容往往写在代码里
    out['length'] = dict(orig=int(o.han.sum()), transl=int(n[~n.original].han.sum()), longest=row(o.sort_values('han').iloc[-1]), shortest=row(pop.iloc[0]),
                         bins=rows, rho=round(float(settled.han.corr(settled.rating, method='spearman')), 3), n=len(settled))


    out['workDays'] = [int(n.pub_local.dt.normalize().nunique()), int((CUTOFF - START).days)]

    # 整条回帖只写了几个字、表情
    q = pd.read_csv(os.path.join(DS, 'posts_text.csv.gz'))
    q['ts_local'] = pd.to_datetime(q.ts_local, format='mixed')
    q = q[in_year(q.ts_local)]
    tx = q.html.fillna('').str.replace(r'(?s)<blockquote.*?</blockquote>', ' ', regex=True).str.replace(r'<[^>]+>', '', regex=True).map(html.unescape)
    q = q.assign(whole=tx.str.replace(r'[\s\W_]+', '', regex=True))
    g = q[q.whole.str.fullmatch('[\u4e00-\u9fff]{2,6}') & ~q.whole.isin(WHOLE_SKIP)]
    c = g.whole.value_counts()
    out['wholePosts'] = [[k, int(x)] for k, x in c.head(40).items() if spread_ok(g[g.whole == k])][:6]
    e = q.assign(em=tx.map(lambda t: sorted(set(EMOJI.findall(t))))).explode('em').dropna(subset=['em'])
    c = e.em.value_counts()
    out['emoji'] = [[k, int(x)] for k, x in c.head(60).items() if spread_ok(e[e.em == k])][:8]
    out['hanPosts'] = int(han_count(tx).sum())

    # 回帖最多的楼
    ff = f[(f.author_type == 'user') & in_year(f.ts_local)]
    t = ff.groupby('thread_id').agg(title=('thread_title', 'first'), n=('post_id', 'size'), people=('author_wid', 'nunique')).sort_values('n', ascending=False).head(3)
    out['threads'] = dict(total=len(ff), top=[dict(title=r.title, n=int(r.n), people=int(r.people)) for r in t.itertuples()])

    # 票数集中度
    c = vn.groupby('who').size().sort_values(ascending=False)
    out['voteSpread'] = dict(half=int((c.cumsum() < c.sum() / 2).sum()) + 1, one=int((c == 1).sum()), voters=len(c))
    return out


def user_extras(p, v, f, u, ref_row):
    """返回 {user_id: dict(oldWorks, firstVote, back, talk)}"""
    pi = p.set_index('page_id')
    U = u.dropna(subset=['wid'])
    wid2uid = dict(zip(U.wid.astype(int), U.user_id)); uid2wid = {b: a for a, b in wid2uid.items()}; name = u.set_index('user_id').name
    out = {}
    put = lambda uid, k, x: out.setdefault(int(uid), {}).__setitem__(k, x)
    vn = v[in_year(v.d) & ~v.anon & (v.dir != 0)].assign(uid=lambda d: d.who.astype(int))

    # 往年发表的作品今年收到的 +1（不算自己投的）
    o = p[p.work & ~p.is_deleted & (p.pub_local < START)][['page_id', 'creators']].explode('creators').dropna()
    o['creators'] = o.creators.astype(int)
    m = vn[vn.dir > 0][['page_id', 'uid']].drop_duplicates().merge(o, on='page_id')
    m = m[m.uid != m.creators]
    custom = custom_avatars(uid2wid[a] for a in m.uid.unique() if a in uid2wid)
    for uid, g in m.groupby('creators'):
        c = g.page_id.value_counts()
        c = c.reset_index().sort_values(['count', 'page_id'], ascending=[False, True])
        put(uid, 'oldWorks', dict(n=len(g), people=int(g.uid.nunique()), pages=len(c), top=[
            dict(title=pi.title[i], wid=int(pi.wid[i]), year=int(pi.pub_local[i].year), n=int(x)) for i, x in zip(c.page_id.head(5), c['count'].head(5))],
            wall=avatar_wall([(int(uid2wid[a]), name.get(a), int(k)) for a, k in g.uid.value_counts().items() if a in uid2wid], custom)))

    # 第一票：pages = 那天投了几篇，same = 另有多少位新人第一天也投了它
    fv = first_votes(p, v, u)
    pop = fv.page_id.value_counts()
    fv = fv.assign(k=fv.page_id.map(pop)).sort_values(['uid', 'k', 'page_id'], ascending=[True, False, True])
    live = set(p[~p.is_deleted].page_id)
    for uid, g in fv.groupby('uid'):
        s = g[g.page_id.isin(live)].head(3)
        if len(s):
            put(uid, 'firstVote', dict(pages=len(g), top=[dict(same=int(k) - 1, **ref_row(i)) for i, k in zip(s.page_id, s.k)]))

    # 隔了一年以上又来：今年第一次活动与此前最后一条记录（全历史）的间隔
    last = pd.read_csv(os.path.join(DS, 'users_last.csv.gz')).set_index('user_id').last_local
    last = pd.to_datetime(last, format='mixed')
    r = load_revs(); r = r[in_year(r.ts_local) & r.user_id.notna()]
    ff = f[(f.author_type == 'user') & in_year(f.ts_local)].assign(uid=lambda d: d.author_wid.map(wid2uid)).dropna(subset=['uid'])
    first = pd.concat([pd.DataFrame(dict(uid=vn.uid, t=vn.d)), pd.DataFrame(dict(uid=r.user_id.astype(int), t=r.ts_local)), pd.DataFrame(dict(uid=ff.uid.astype(int), t=ff.ts_local))]).groupby('uid').t.min()
    for uid, t in first.items():
        a = last.get(uid)
        if a is not None and not pd.isna(a) and (t - a).days >= 365:
            put(uid, 'back', dict(last=str(a.date()), days=int((t - a).days)))

    # 回复最多的人：直接回复同一个人 ≥3 次
    par = f[f.author_type == 'user'].set_index('post_id').author_wid
    x = ff[ff.parent_id.notna()].assign(to=lambda d: d.parent_id.map(par).map(wid2uid)).dropna(subset=['to'])
    x = x.assign(uid=x.uid.astype(int), to=x.to.astype(int)); x = x[x.uid != x.to]
    c = x.groupby(['uid', 'to']).size().rename('n').reset_index().sort_values(['uid', 'n', 'to'], ascending=[True, False, True])
    for uid, g in c[c.n >= 3].groupby('uid'):
        put(uid, 'talk', [dict(name=str(name.get(i) or uid2wid[i]), wid=int(uid2wid[i]), n=int(k)) for i, k in zip(g.to.head(3), g.n.head(3))])
    return out


if __name__ == '__main__':
    import json
    a = (load_pages(), load_votes(), load_forum(), load_users())
    pi_ = a[0].set_index('page_id')
    a = (*a, lambda i: dict(title=pi_.title[i], wid=int(pi_.wid[i])))
    print(json.dumps(site_extras(*a), ensure_ascii=False, indent=1))
    if '--users' in sys.argv:
        x = user_extras(*a)
        print({k: sum(k in y for y in x.values()) for k in ('oldWorks', 'firstVote', 'back', 'talk')})
