"""Second batch: advisor-suggested site metrics, validated on real data."""
import sys
import os
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

p = load_pages(); v = load_votes(); r = load_revs(); f = load_forum(); u = load_users()
res = {}
P26 = lambda ts: (ts >= '2026-01-01') & (ts < END)
wid2uid = u.dropna(subset=['wid']).assign(wid=lambda d: d.wid.astype(int)).set_index('wid').user_id
uid2first = u.set_index('user_id').first_local
w26 = p[p.work & P26(p.pub_local)]

# ---- capture lag artefact (data-quality, reported in audit) ----
o = p[p.work & p.original & (p.pub_local >= '2025-01-01') & (p.pub_local < END)].copy()
o['m'] = o.pub_local.dt.to_period('M').astype(str)
t = o.groupby('m').agg(n=('page_id', 'size'), deleted=('is_deleted', 'sum'),
                       fast=('days_alive', lambda s: int((s <= 1).sum())))
res['orig_monthly_deletion'] = t.reset_index().to_dict('records')
live = {}
for yr in (2025, 2026):
    w = p[p.work & (p.pub_local >= f'{yr}-01-01') & (p.pub_local < f'{yr}-{END_MD}')]
    live[yr] = dict(live_originals=int((w.original & ~w.is_deleted).sum()), live_translations=int((~w.original & ~w.is_deleted).sum()))
    w9 = w[w.pub_local.dt.month >= 9]
    live[yr]['sep_dec_originals_all'] = int(w9.original.sum())
    live[yr]['sep_dec_originals_deleted'] = int((w9.original & w9.is_deleted).sum())
res['live_works_yoy'] = live

# ---- (a) forum response coverage ----
f26 = f.copy()
first_ts = f26.groupby('thread_id').ts_local.min()
th = f26.sort_values(['ts_local', 'post_id']).groupby('thread_id').first()[['ts_local', 'author_wid', 'cat']]
th = th[P26(th.ts_local)]
others = f26.merge(th[['author_wid']].rename(columns={'author_wid': 'op'}), left_on='thread_id', right_index=True)
others = others[others.author_wid != others.op]
first_reply = others.groupby('thread_id').ts_local.min()
th['wait_h'] = (first_reply.reindex(th.index) - th.ts_local).dt.total_seconds() / 3600
resp = {}
for cat, g in th.groupby('cat'):
    if len(g) < 30:
        continue
    eligible = g[g.ts_local <= CUTOFF - pd.Timedelta(days=7)]
    k7 = int((eligible.wait_h <= 24 * 7).sum()); n7 = len(eligible)
    k24 = int((eligible.wait_h <= 24).sum())
    resp[cat] = dict(threads=len(g), n_eligible=n7, replied_24h=k24 / n7 if n7 else None, replied_7d=k7 / n7 if n7 else None,
                     ci7=wilson(k7, n7), never_replied=int(eligible.wait_h.isna().sum()),
                     median_wait_h=float(g.wait_h.median()), median_wait_ci=boot_ci(g.wait_h.dropna().values))
res['forum_response'] = resp

# ---- (b) reply relay ----
p26 = f26[P26(f26.ts_local)]
par = f26.set_index('post_id')[['author_wid', 'parent_id']]
rp = p26[p26.parent_id.notna()].copy()
rp['parent_author'] = rp.parent_id.map(par.author_wid)
rp = rp[rp.parent_author.notna() & (rp.parent_author != rp.author_wid)]
got = set(rp.parent_id.astype(int))
relay = {}
for cat, g in p26.groupby('cat'):
    if len(g) < 500:
        continue
    relay[cat] = dict(posts=len(g), share_got_reply_from_other=float(g.post_id.isin(got).mean()))
# back-and-forth: A replies to B and B replies to A within same thread
pairs = rp.assign(a=rp.author_wid.astype(int), b=rp.parent_author.astype(int))[['thread_id', 'a', 'b']].drop_duplicates()
fw = set(map(tuple, pairs[['thread_id', 'a', 'b']].values))
mutual = sum(1 for (t_, a, b) in fw if (t_, b, a) in fw) // 2
res['reply_relay'] = dict(by_category=relay, direct_replies_to_others=len(rp), mutual_pairs_in_thread=mutual)

# ---- (c) maintenance footprint ----
creators = p.set_index('page_id').creators
works_all = set(p[p.work].page_id)
rr = r[P26(r.ts_local) & (r.type != 'PAGE_CREATED') & r.page_id.isin(works_all) & r.user_id.notna()].copy()
rr['own'] = [uid in creators.get(pid, ()) for pid, uid in zip(rr.page_id, rr.user_id.astype(int))]
maint = rr[~rr.own]
by_user = maint.groupby('user_id').size().sort_values(ascending=False)
res['maintenance'] = dict(
    revisions_on_works=len(rr), by_non_creators=len(maint), share_non_creator=float(len(maint) / len(rr)),
    type_mix_non_creator=maint.type.value_counts().to_dict(),
    works_touched_by_others=int(maint.page_id.nunique()), maintainers=int(maint.user_id.nunique()),
    top10_share=float(by_user.head(10).sum() / by_user.sum()), top1=int(by_user.iloc[0]),
    source_edits_by_others_on_others_works=int((maint.type == 'SOURCE_CHANGED').sum()))

# ---- (d) voter cohort strata ----
vv = v[P26(v.d) & ~v.anon & (v.dir != 0)].copy()
vv['coh'] = vv.who.astype(int).map(uid2first).dt.year
res['vote_cohorts_2026'] = vv.coh.value_counts().sort_index().astype(int).to_dict()
res['vote_cohorts_2026_voters'] = vv.drop_duplicates('who').coh.value_counts().sort_index().astype(int).to_dict()

# ---- (e) audience overlap orig vs transl ----
kind = p.set_index('page_id').kind
work_mask = p.set_index('page_id').work
vv['kind'] = vv.page_id.map(kind)
vv = vv[vv.page_id.map(work_mask).fillna(False).astype(bool)]
per = vv.groupby(['who', 'kind']).size().unstack(fill_value=0)
act = per[(per.sum(axis=1) >= 10)]
br = p.set_index('page_id').branch
vv['branch'] = vv.page_id.map(br)
jp_voters = set(vv[vv.branch == 'jp'].who)
res['audience_overlap'] = dict(
    voters_10plus=len(act), both=int(((act.original > 0) & (act.translation > 0)).sum()),
    only_original=int(((act.original > 0) & (act.translation == 0)).sum()),
    only_translation=int(((act.original == 0) & (act.translation > 0)).sum()),
    jp_voters=len(jp_voters),
    jp_voters_share_of_all_voters=len(jp_voters) / vv.who.nunique(),
    translation_vote_share=float((vv.kind == 'translation').mean()))

# ---- (f) newcomer entry points ----
nu = u[P26(u.first_local) & (u.first_type == 'vote')].copy()
nu['uid'] = nu.user_id.astype(str)
first_day = v[v.who.isin(set(nu.uid))].merge(nu[['uid', 'first_local']], left_on='who', right_on='uid')
first_day = first_day[first_day.d == first_day.first_local.dt.normalize()]
first_day['cat'] = first_day.page_id.map(p.set_index('page_id').cat)
first_day['contest'] = first_day.page_id.map(p.set_index('page_id').tagset).apply(
    lambda s: isinstance(s, frozenset) and any(('2026' in t and ('竞赛' in t or '征文' in t or '家具城' in t)) for t in s))
fd_user = first_day.groupby('uid').agg(any_art=('cat', lambda s: (s == 'art').any()), any_contest=('contest', 'any'))
nu = nu.set_index('uid').join(fd_user)
vt = v[P26(v.d)].groupby('who').d.nunique()
nu['vote_days'] = vt.reindex(nu.index).fillna(0)
res['newcomer_entry'] = dict(
    n_vote_first=len(nu), entry_art=int(nu.any_art.fillna(False).sum()), entry_contest=int(nu.any_contest.fillna(False).sum()),
    by_join_month=nu.first_local.dt.month.value_counts().sort_index().to_dict(),
    returned_on_5plus_days=float((nu.vote_days >= 5).mean()),
    returned_art_entry=float((nu[nu.any_art.fillna(False)].vote_days >= 5).mean()) if nu.any_art.fillna(False).sum() else None,
    returned_contest_entry=float((nu[nu.any_contest.fillna(False)].vote_days >= 5).mean()),
    returned_other_entry=float((nu[~nu.any_contest.fillna(False) & ~nu.any_art.fillna(False)].vote_days >= 5).mean()))

# ---- (i) critique stratified by debut status ----
allw = p[p.work].explode('creators').dropna(subset=['creators'])
first_work_ts = allw.groupby('creators').pub_local.min()
crit = f[(f.cat == '帮助：草稿与批判') & P26(f.ts_local)]
crit_auth = set(crit.groupby('thread_id').first().author_wid.dropna().astype(int).map(wid2uid).dropna().astype(int))
o26 = w26[w26.original].copy()
o26['crit'] = o26.creators.apply(lambda cs: any(c in crit_auth for c in cs))
o26['debut'] = o26.creators.apply(lambda cs: bool(cs) and all(first_work_ts.get(c, pd.Timestamp('2100')) >= pd.Timestamp('2026-01-01') for c in cs))
strat = {}
for deb, g in o26.groupby('debut'):
    for cr, h in g.groupby('crit'):
        k, n = int(h.is_deleted.sum()), len(h)
        strat[f'debut={deb},crit={cr}'] = dict(n=n, deleted_rate=k / n, ci=wilson(k, n),
                                               median_rating_live=float(h[~h.is_deleted].rating.median()) if (~h.is_deleted).any() else None)
res['critique_stratified'] = strat

# ---- (j) first-vote wait for 2026 works ----
vw = v[(v.dir != 0)].merge(w26[['page_id', 'pub_local', 'kind', 'is_deleted']], on='page_id')
vw['age'] = (vw.d - vw.pub_local.dt.normalize()).dt.days
fv = vw.groupby('page_id').age.min()
v10 = vw.sort_values('age').groupby('page_id').age.apply(lambda s: s.iloc[9] if len(s) >= 10 else np.nan)
res['first_vote_wait'] = dict(n=len(fv), share_first_vote_same_day=float((fv <= 0).mean()),
                              median_days_to_10_votes=float(v10.median()), reached_10=int(v10.notna().sum()))

# ---- (g) taste clusters (feasibility) ----
from sklearn.cluster import KMeans  # noqa
from sklearn.metrics import silhouette_score, adjusted_rand_score  # noqa
up = v[P26(v.d) & ~v.anon & (v.dir > 0)].merge(p[['page_id', 'tagset', 'kind', 'cat', 'branch', 'work']], on='page_id')
up = up[up.work]
FEATS = ['scp', 'tale', 'goi', 'wanderers', 'art', 'article']
GENRE = ['搞笑', '恐怖', '悲剧', '喜剧', '奇幻', '科幻', '战争', '温馨', '合著', '中心']
rows = []
for who, g in up.groupby('who'):
    if len(g) < 50:
        continue
    vec = [(g.cat == c).mean() for c in FEATS] + [(g.kind == 'translation').mean(), (g.branch == 'jp').mean()]
    vec += [g.tagset.apply(lambda s, t=t: t in s).mean() for t in GENRE]
    rows.append([who] + vec)
X = pd.DataFrame(rows, columns=['who'] + FEATS + ['transl', 'jp'] + GENRE).set_index('who')
X = X.loc[:, X.std() > 0]
Z = (X - X.mean()) / X.std()
sil = {}
for k in (4, 5, 6, 7):
    km = KMeans(k, n_init=10, random_state=0).fit(Z)
    sil[k] = float(silhouette_score(Z, km.labels_))
k = 6
base = KMeans(k, n_init=10, random_state=0).fit(Z)
aris = []
rng = np.random.default_rng(0)
for i in range(10):
    idx = rng.choice(len(Z), int(len(Z) * .8), replace=False)
    km = KMeans(k, n_init=10, random_state=i + 1).fit(Z.iloc[idx])
    aris.append(adjusted_rand_score(base.labels_[idx], km.labels_))
cent = pd.DataFrame(base.cluster_centers_, columns=Z.columns)
desc = {int(i): dict(size=int((base.labels_ == i).sum()), top=cent.loc[i].sort_values(ascending=False).head(3).round(2).to_dict())
        for i in range(k)}
res['taste_clusters_feasibility'] = dict(voters_50plus_up=len(X), silhouette=sil, ari_stability_k6=[float(np.mean(aris)), float(np.min(aris))],
                                         clusters=desc)

save('site2', res)
import json
print(json.dumps(res, ensure_ascii=False, indent=1, default=str))
