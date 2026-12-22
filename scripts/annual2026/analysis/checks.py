import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import *
p = load_pages(); v = load_votes(); pi = p.set_index('page_id')
res = {}
# (a) 04-04 composition
d = v[(v.d >= '2026-03-30') & (v.d <= '2026-04-08') & (v.dir != 0)]
res['apr_window'] = d.groupby('d').agg(votes=('dir', 'size'), voters=('who', 'nunique'), pages=('page_id', 'nunique')).reset_index().astype({'d': str}).to_dict('records')
x = d[d.d == '2026-04-04']
top = x.groupby('page_id').size().sort_values(ascending=False).head(8)
res['apr04_top_pages'] = [dict(slug=pi.slug.get(i), title=pi.title.get(i), pub=str(pi.pub_local.get(i))[:10], n=int(n)) for i, n in top.items()]
pv = x.groupby('who').size()
res['apr04_voter_concentration'] = dict(voters=len(pv), top10_share=float(pv.sort_values(ascending=False).head(10).sum() / pv.sum()), max=int(pv.max()))
# (b) CN-1109 revival daily pattern
pid = p[(p.slug == 'scp-cn-1109') & ~p.is_deleted].page_id.iloc[0]
s = v[(v.page_id == pid) & (v.d >= '2026-01-01')].groupby(v.d.dt.to_period('M')).size()
res['cn1109_monthly_2026'] = {str(k): int(c) for k, c in s.items()}
s2 = v[(v.page_id == pid) & (v.d >= '2026-01-01')].groupby('d').size().sort_values(ascending=False).head(5)
res['cn1109_top_days'] = {str(k.date()): int(c) for k, c in s2.items()}
for slug in ['scp-173', 'scp-cn-1000']:
    q = p[(p.slug == slug) & ~p.is_deleted].page_id.iloc[0]
    s = v[(v.page_id == q) & (v.d >= '2026-01-01')].groupby(v.d.dt.to_period('M')).size()
    res[f'{slug}_monthly_2026'] = {str(k): int(c) for k, c in s.items()}
# (c) contest vs non-contest stratified by debut
allw = p[p.work].explode('creators').dropna(subset=['creators'])
fwt = allw.groupby('creators').pub_local.min()
o = p[p.work & p.original & (p.pub_local >= '2026-01-01') & (p.pub_local < END)].copy()
o['debut'] = o.creators.apply(lambda cs: bool(cs) and all(fwt.get(c, pd.Timestamp('2100')) >= pd.Timestamp('2026-01-01') for c in cs))
o['contest'] = o.tagset.apply(lambda s: any(('2026' in t and ('竞赛' in t or '征文' in t or '家具城' in t or '电竞' in t)) for t in s))
st = {}
for (db, ct), g in o.groupby(['debut', 'contest']):
    k = int(g.is_deleted.sum())
    st[f'debut={db},contest={ct}'] = dict(n=len(g), deleted=k / len(g), ci=wilson(k, len(g)), med_rating_live=float(g[~g.is_deleted].rating.median()))
res['contest_stratified'] = st
# (d) delete-and-repost: deleted 2026 original whose creator published a live work with same title within 30 days after
dl = o[o.is_deleted].explode('creators')
lv = p[p.work & ~p.is_deleted & (p.pub_local >= '2026-01-01')].explode('creators')[['creators', 'title', 'pub_local']]
m = dl.merge(lv, on='creators', suffixes=('', '_n'))
m = m[(m.pub_local_n > m.pub_local) & (m.pub_local_n <= m.pub_local + pd.Timedelta(days=60)) & (m.title == m.title_n)]
res['delete_repost_same_title_60d'] = dict(deleted_originals=int(o.is_deleted.sum()), reposted=int(m.page_id.nunique()))
save('checks', res)
import json; print(json.dumps(res, ensure_ascii=False, indent=1, default=str))
