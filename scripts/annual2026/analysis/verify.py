"""Round-2 '待核' items: recompute with the stricter definitions the advisors asked for."""
import sys
import os
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

p = load_pages(); v = load_votes(); r = load_revs(); f = load_forum(); u = load_users()
pi = p.set_index('page_id')
P26 = lambda ts: (ts >= '2026-01-01') & (ts < END)
wid2uid = u.dropna(subset=['wid']).assign(wid=lambda d: d.wid.astype(int)).set_index('wid').user_id
first_local = u.set_index('user_id').first_local
res = {}

# 1. cohort-share denominator
v26 = v[P26(v.d) & (v.dir != 0)]
named = v26[~v26.anon].copy()
named['coh'] = named.who.astype(int).map(first_local).dt.year
res['cohort_denominator'] = dict(votes_2026=len(v26), anon_votes=int(v26.anon.sum()), named_votes=len(named),
                                 named_no_first_activity=int(named.coh.isna().sum()),
                                 share_2025_2026_cohorts_of_named=float(named.coh.isin([2025, 2026]).mean()),
                                 share_2025_2026_cohorts_of_all=float(named.coh.isin([2025, 2026]).sum() / len(v26)))

# 2. exposure-aligned votes: originals vs translations, live works published Jan-Oct 2026, votes within 30 days
w = p[p.work & (p.pub_local >= '2026-01-01') & (p.pub_local < '2026-11-01')]
vw = v[v.dir != 0].merge(w[['page_id', 'pub_local', 'kind', 'is_deleted', 'branch']], on='page_id')
vw = vw[(vw.d - vw.pub_local.dt.normalize()).dt.days.between(-1, 30)]
c30 = vw.groupby('page_id').size().reindex(w.page_id, fill_value=0)
ww = w.set_index('page_id').assign(v30=c30)
alive = ww[~ww.is_deleted]
expo = {}
for k, g in alive.groupby('kind'):
    expo[k] = dict(n=len(g), median_votes_30d=float(g.v30.median()), ci=boot_ci(g.v30.values), mean=float(g.v30.mean()))
for b in ('en', 'jp'):
    g = alive[(alive.kind == 'translation') & (alive.branch == b)]
    expo[f'translation_{b}'] = dict(n=len(g), median_votes_30d=float(g.v30.median()), ci=boot_ci(g.v30.values))
res['exposure_aligned_votes'] = expo

# 3. debut vs other originals: 30-day cumulative deletion, full 30-day cohorts only, with category strata
allw = p[p.work].explode('creators').dropna(subset=['creators'])
fwt = allw.groupby('creators').pub_local.min()
o = p[p.work & p.original & (p.pub_local >= '2026-01-01') & (p.pub_local < CUTOFF - pd.Timedelta(days=30))].copy()
o['debut'] = o.creators.apply(lambda cs: bool(cs) and all(fwt.get(c, pd.Timestamp('2100')) >= pd.Timestamp('2026-01-01') for c in cs))
o['del30'] = o.is_deleted & (o.days_alive <= 30)
deb = {}
for (d_, cat), g in o.groupby(['debut', 'cat']):
    if len(g) >= 30:
        k = int(g.del30.sum())
        deb[f'{"debut" if d_ else "other"}:{cat}'] = dict(n=len(g), rate=k / len(g), ci=wilson(k, len(g)))
for d_, g in o.groupby('debut'):
    k = int(g.del30.sum())
    deb['debut' if d_ else 'other'] = dict(n=len(g), rate=k / len(g), ci=wilson(k, len(g)))
res['debut_30d_deletion'] = deb

# 4. newcomer retention, equal windows: cohorts Jan-May 2026, months m+1..m+6
act = pd.concat([
    v[P26(v.d) & ~v.anon][['who', 'd']].assign(uid=lambda d: d.who.astype(int)).rename(columns={'d': 't'})[['uid', 't']],
    f[P26(f.ts_local)].assign(uid=lambda d: d.author_wid.map(wid2uid)).dropna(subset=['uid']).rename(columns={'ts_local': 't'})[['uid', 't']],
    r[P26(r.ts_local)].dropna(subset=['user_id']).rename(columns={'user_id': 'uid', 'ts_local': 't'})[['uid', 't']],
])
act['uid'] = act.uid.astype(int)
act['m'] = act.t.dt.month
am = act.groupby('uid').m.apply(set)
nu = u[(u.first_local >= '2026-01-01') & (u.first_local < '2026-06-01')].copy()
nu['m0'] = nu.first_local.dt.month
nu['months'] = nu.user_id.map(am)
nu['ret3'] = [isinstance(s, set) and any((m0 + k) in s for k in (1, 2, 3)) for s, m0 in zip(nu.months, nu.m0)]
nu['sticky'] = [isinstance(s, set) and sum((m0 + k) in s for k in range(1, 7)) >= 3 for s, m0 in zip(nu.months, nu.m0)]
ret = {}
for ft, g in nu.groupby('first_type'):
    ret[ft] = dict(n=len(g), return_within_3m=float(g.ret3.mean()), ci=wilson(int(g.ret3.sum()), len(g)),
                   active_3of6=float(g.sticky.mean()))
ret['all'] = dict(n=len(nu), return_within_3m=float(nu.ret3.mean()), ci=wilson(int(nu.ret3.sum()), len(nu)),
                  active_3of6=float(nu.sticky.mean()), ci_sticky=wilson(int(nu.sticky.sum()), len(nu)))
# same for 2025 Sep cohort? (capture after Aug 2025 rebuild is fine for users: votes are backfilled) -> 2025 Jan-May cohort
act25 = pd.concat([
    v[(v.d >= '2025-01-01') & (v.d < END25) & ~v.anon][['who', 'd']].assign(uid=lambda d: d.who.astype(int)).rename(columns={'d': 't'})[['uid', 't']],
    f[(f.ts_local >= '2025-01-01') & (f.ts_local < END25)].assign(uid=lambda d: d.author_wid.map(wid2uid)).dropna(subset=['uid']).rename(columns={'ts_local': 't'})[['uid', 't']],
])
act25['uid'] = act25.uid.astype(int); act25['m'] = act25.t.dt.month
am25 = act25.groupby('uid').m.apply(set)
n25 = u[(u.first_local >= '2025-01-01') & (u.first_local < '2025-06-01')].copy()
n25['m0'] = n25.first_local.dt.month
n25['months'] = n25.user_id.map(am25)
n25['ret3'] = [isinstance(s, set) and any((m0 + k) in s for k in (1, 2, 3)) for s, m0 in zip(n25.months, n25.m0)]
ret['all_2025_same_def'] = dict(n=len(n25), return_within_3m=float(n25.ret3.mean()), ci=wilson(int(n25.ret3.sum()), len(n25)))
res['newcomer_retention'] = ret

# 5. cleaned citations
refs = pd.read_csv(os.path.join(DS, 'refs_cur.csv.gz'))
refs['t'] = refs.target.str.lower().str.replace(r'^/', '', regex=True)
BAD = {'a', '<a', 'collapsible', 'module', 'include', 'hcell', 'div', 'span', 'image', 'size', 'tabview', 'iframe', 'html'}
refs = refs[~refs.t.isin(BAD)]
slug2pid = p[~p.is_deleted].drop_duplicates('slug').set_index('slug').page_id
refs['tpid'] = refs.t.map(slug2pid)
refs = refs.dropna(subset=['tpid']).astype({'tpid': int})
refs = refs[refs.src_page_id != refs.tpid].drop_duplicates(['src_page_id', 'tpid'])
hub = p.set_index('page_id').tagset.apply(lambda s: '中心' in s or '导航' in s)
src = set(p[p.work & P26(p.pub_local) & ~p.is_deleted].page_id)
tgt_ok = set(p[p.work].page_id) - set(hub[hub].index)
x = refs[refs.src_page_id.isin(src) & refs.tpid.isin(tgt_ok)].copy()
x['same_author'] = [bool(set(pi.creators.get(a, ())) & set(pi.creators.get(b, ()))) for a, b in zip(x.src_page_id, x.tpid)]
xc = x[~x.same_author]
top = xc.tpid.value_counts().head(12)
res['citations_clean'] = dict(
    works_2026_live=len(src), citing_any_work=int(x.src_page_id.nunique()), citing_others_work=int(xc.src_page_id.nunique()),
    top_targets=[dict(title=pi.title.get(i), slug=pi.slug.get(i), year=int(pi.y.get(i)), kind=pi.kind.get(i), n=int(c)) for i, c in top.items()],
    target_year_dist=xc.tpid.map(pi.y).value_counts().sort_index().astype(int).to_dict())
xo = xc[xc.tpid.map(pi.original)]
cited = xo.explode('tpid').assign(cre=lambda d: d.tpid.map(pi.creators)).explode('cre').dropna(subset=['cre']).groupby('cre').src_page_id.nunique()
res['citations_clean']['original_authors_cited'] = dict(n=int(len(cited)), cited_3plus=int((cited >= 3).sum()), max=int(cited.max()))
top26 = xc[xc.tpid.isin(src)].tpid.value_counts().head(8)
res['citations_clean']['most_cited_2026_works'] = [dict(title=pi.title.get(i), slug=pi.slug.get(i), n=int(c)) for i, c in top26.items()]

# 6. re-encounter coverage (per-user): same page, two activities >=30 days apart in 2026, at least one forum/revision
fv = v[P26(v.d) & ~v.anon & (v.dir != 0)].assign(uid=lambda d: d.who.astype(int), kind='vote', t=lambda d: d.d)[['uid', 'page_id', 't', 'kind']]
ff = f[P26(f.ts_local) & f.thread_page_id.notna()].assign(uid=lambda d: d.author_wid.map(wid2uid), page_id=lambda d: d.thread_page_id.astype(int), kind='post', t=lambda d: d.ts_local.dt.normalize())
ff = ff.dropna(subset=['uid'])[['uid', 'page_id', 't', 'kind']]
rv = r[P26(r.ts_local) & r.user_id.notna()].assign(uid=lambda d: d.user_id.astype(int), kind='rev', t=lambda d: d.ts_local.dt.normalize())[['uid', 'page_id', 't', 'kind']]
ev = pd.concat([fv, ff, rv])
ev['uid'] = ev.uid.astype(int)
g = ev.groupby(['uid', 'page_id']).agg(span=('t', lambda s: (s.max() - s.min()).days), kinds=('kind', lambda s: set(s)))
g = g[(g.span >= 30) & g.kinds.apply(lambda k: bool(k & {'post', 'rev'}))]
per = g.groupby(level=0).size()
res['re_encounter'] = dict(users_1plus=int(len(per)), users_3plus=int((per >= 3).sum()), max=int(per.max()))

# 7. original/translation crossover coverage
vv = v[P26(v.d) & ~v.anon & (v.dir != 0)].merge(p[p.work][['page_id', 'kind']], on='page_id')
c = vv.groupby(['who', 'kind']).page_id.nunique().unstack(fill_value=0)
c = c[c.sum(axis=1) >= 20]
res['crossover'] = dict(eligible_20plus=len(c), both_5plus=int(((c.original >= 5) & (c.translation >= 5)).sum()))

save('verify', res)
import json
print(json.dumps(res, ensure_ascii=False, indent=1, default=str))
