"""Per-user card feasibility: coverage (how many users qualify) + distributions + owner example."""
import sys
import os
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

p = load_pages(); v = load_votes(); r = load_revs(); f = load_forum(); u = load_users()
P26 = lambda ts: (ts >= '2026-01-01') & (ts < END)
wid2uid = u.dropna(subset=['wid']).assign(wid=lambda d: d.wid.astype(int)).set_index('wid').user_id
pi = p.set_index('page_id')
w26 = p[p.work & P26(p.pub_local)]
res = {}
q = lambda s: {k: float(x) for k, x in s.quantile([.1, .25, .5, .75, .9]).items()}

vv = v[P26(v.d) & ~v.anon].copy()
vv['uid'] = vv.who.astype(int)
vv['pub'] = vv.page_id.map(pi.pub_local)
vv['work'] = vv.page_id.map(pi.work).fillna(False).astype(bool)
vote_n = vv[vv.dir != 0].groupby('uid').size()
res['active_population'] = dict(voters=int(len(vote_n)), voters_10plus=int((vote_n >= 10).sum()), voters_50plus=int((vote_n >= 50).sum()))

# U1 archaeology index (>=20 votes)
x = vv[(vv.dir != 0) & vv.pub.notna()].copy()
x['age_y'] = (x.d - x.pub).dt.days / 365.25
g = x.groupby('uid').agg(n=('age_y', 'size'), old_share=('pub', lambda s: float((s < '2026-01-01').mean())), med_age=('age_y', 'median'))
g = g[g.n >= 20]
res['u_archaeology'] = dict(eligible=len(g), old_share=q(g.old_share), median_page_age_years=q(g.med_age),
                            share_users_majority_old=float((g.old_share > .5).mean()))

# U2 early spotter: upvote a 2026 work before it had 20% of its eventual votes, work ends in top decile of its cat (live)
vw = v[v.dir != 0].merge(w26[['page_id', 'cat', 'rating', 'is_deleted', 'pub_local', 'creators']], on='page_id')
vw = vw[~vw.anon]
tot = vw.groupby('page_id').size()
vw = vw.sort_values('d')
day_cnt = vw.groupby(['page_id', 'd']).size().groupby(level=0).cumsum().rename('cum_end')
vw = vw.join(day_cnt, on=['page_id', 'd'])
vw['day_n'] = vw.groupby(['page_id', 'd']).dir.transform('size')
vw['before'] = vw.cum_end - vw.day_n          # votes strictly before that day
vw['tot'] = vw.page_id.map(tot)
live = w26[~w26.is_deleted]
thr = live.groupby('cat').rating.quantile(.9)
vw['top'] = (~vw.is_deleted) & (vw.rating >= vw.cat.map(thr))
vw['own'] = [int(w) in c for w, c in zip(vw.who, vw.creators)]
early = vw[(vw.dir > 0) & vw.top & ~vw.own & (vw.before < 0.2 * vw.tot) & (vw.tot >= 20)]
es = early.groupby('who').size()
res['u_early_spotter'] = dict(
    top_decile_works=int(vw[vw.top].page_id.nunique()),
    share_of_top_votes_that_are_early=float(len(early) / max(len(vw[(vw.dir > 0) & vw.top & ~vw.own & (vw.tot >= 20)]), 1)),
    users_with_1plus=int((es >= 1).sum()), users_with_3plus=int((es >= 3).sum()), users_with_10plus=int((es >= 10).sum()),
    max=int(es.max()), dist=q(es))

# U3 mind changes per user
vs = v[~v.anon].sort_values(['page_id', 'who', 'd'])
vs['prev'] = vs.groupby(['page_id', 'who']).dir.shift()
ch = vs[P26(vs.d) & vs.prev.notna() & (vs.prev != vs.dir)].groupby('who').size()
res['u_mind_changes'] = dict(users=int(len(ch)), users_3plus=int((ch >= 3).sum()), max=int(ch.max()))

# U4 forum persona & first responder
f26 = f[P26(f.ts_local)].copy()
f26['uid'] = f26.author_wid.map(wid2uid)
posts = f26.groupby('uid').size()
th = f.sort_values(['ts_local', 'post_id']).groupby('thread_id').first()[['ts_local', 'author_wid']]
fo = f.merge(th[['author_wid']].rename(columns={'author_wid': 'op'}), left_on='thread_id', right_index=True)
fo = fo[(fo.author_wid != fo.op)]
first_resp = fo.sort_values(['ts_local', 'post_id']).groupby('thread_id').first()
first_resp = first_resp[P26(first_resp.ts_local)]
fr = first_resp.author_wid.map(wid2uid).value_counts()
par = f.set_index('post_id').author_wid
rep = f26[f26.parent_id.notna()].copy()
rep['to'] = rep.parent_id.map(par)
rep = rep[rep.to.notna() & (rep.to != rep.author_wid)]
recv = rep.to.map(wid2uid).value_counts()
res['u_forum'] = dict(posters=int(len(posts)), posters_10plus=int((posts >= 10).sum()), posters_50plus=int((posts >= 50).sum()),
                      first_responders_1plus=int((fr >= 1).sum()), first_responders_5plus=int((fr >= 5).sum()), first_resp_max=int(fr.max()),
                      users_received_replies_5plus=int((recv >= 5).sum()),
                      top_cat_share=f26.groupby('uid').cat.agg(lambda s: s.value_counts(normalize=True).iloc[0]).pipe(q))

# U5 authors: 2026 works & supporters
cre = w26.explode('creators').dropna(subset=['creators'])
cre['creators'] = cre.creators.astype(int)
authors26 = cre.creators.unique()
upv = v[(v.dir > 0) & ~v.anon].merge(cre[['page_id', 'creators']], on='page_id')
upv = upv[upv.who.astype(int) != upv.creators]
sup = upv.groupby('creators').who.nunique()
rep_sup = upv.groupby(['creators', 'who']).page_id.nunique()
rep3 = (rep_sup >= 3).groupby(level=0).sum()
first_local = u.set_index('user_id').first_local
upv['sup_new'] = upv.who.astype(int).map(first_local).ge(pd.Timestamp('2026-01-01'))
newshare = upv.drop_duplicates(['creators', 'who']).groupby('creators').sup_new.mean()
res['u_authors'] = dict(creators_2026=int(len(authors26)),
                        with_live_work=int(cre[~cre.is_deleted].creators.nunique()),
                        distinct_supporters=q(sup), repeat_supporters_3plus_users=int((rep3 >= 1).sum()),
                        supporters_newcomer_share=q(newshare))

# U6 cited-by (others' works linking to your works, from current versions)
refs = pd.read_csv(os.path.join(DS, 'refs_cur.csv.gz'))
refs['t'] = refs.target.str.lower().str.replace(r'^/', '', regex=True)
slug2pid = p[~p.is_deleted].drop_duplicates('slug').set_index('slug').page_id
refs['tpid'] = refs.t.map(slug2pid)
refs = refs.dropna(subset=['tpid']).astype({'tpid': int}).drop_duplicates(['src_page_id', 'tpid'])
refs = refs[refs.src_page_id != refs.tpid]
src_new = set(w26[~w26.is_deleted].page_id)
refs = refs[refs.src_page_id.isin(src_new)]
refs['src_cre'] = refs.src_page_id.map(pi.creators)
refs['t_cre'] = refs.tpid.map(pi.creators)
refs = refs[refs.t_cre.apply(lambda c: isinstance(c, tuple) and len(c) > 0)]
refs['cross'] = [not (set(a) & set(b)) for a, b in zip(refs.src_cre, refs.t_cre)]
cx = refs[refs.cross].explode('t_cre')
cited = cx.groupby('t_cre').src_page_id.nunique()
res['u_cited_by'] = dict(authors_cited_by_others_2026_works=int(len(cited)), cited_3plus=int((cited >= 3).sum()), max=int(cited.max()))

# U7 maintenance on others' works
rr = r[P26(r.ts_local) & (r.type != 'PAGE_CREATED') & r.user_id.notna() & r.page_id.isin(set(p[p.work].page_id))].copy()
rr['own'] = [int(uid) in pi.creators.get(pid, ()) for pid, uid in zip(rr.page_id, rr.user_id)]
m = rr[~rr.own].groupby('user_id').page_id.nunique()
res['u_maintenance'] = dict(users_5plus_pages=int((m >= 5).sum()), users_1plus=int(len(m)))

# U8 taste drift H1 vs H2 by category share
xx = vv[(vv.dir > 0) & vv.work].copy()
xx['cat'] = xx.page_id.map(pi.cat)
xx['h'] = np.where(xx.d < '2026-07-01', 1, 2)
cnt = xx.groupby(['uid', 'h']).size().unstack(fill_value=0)
elig = cnt[(cnt.get(1, 0) >= 25) & (cnt.get(2, 0) >= 25)].index
from scipy.spatial.distance import jensenshannon  # noqa
cats = ['scp', 'tale', 'goi', 'wanderers', 'art', 'article', 'other']
dist = xx[xx.uid.isin(elig)].groupby(['uid', 'h']).cat.value_counts(normalize=True).unstack(fill_value=0).reindex(columns=cats, fill_value=0)
js = pd.Series({uid: jensenshannon(dist.loc[(uid, 1)], dist.loc[(uid, 2)]) for uid in elig})
res['u_taste_drift'] = dict(eligible=int(len(elig)), js=q(js), share_js_gt_0_2=float((js > .2).mean()))

# U9 newcomer journey
nu = u[P26(u.first_local)].copy()
fp = f26.groupby('uid').ts_local.min()
fw = cre.groupby('creators').pub_local.min()
nu['d_forum'] = (nu.user_id.map(fp) - nu.first_local).dt.days
nu['d_work'] = (nu.user_id.map(fw) - nu.first_local).dt.days
res['u_newcomer_journey'] = dict(n=len(nu), reached_forum=int(nu.d_forum.notna().sum()), reached_work=int(nu.d_work.notna().sum()),
                                 median_days_to_forum=float(nu.d_forum.median()), median_days_to_work=float(nu.d_work.median()))

# Coverage table: users with any 2026 activity
act_users = set(vote_n.index) | set(posts.index.dropna().astype(int)) | set(r[P26(r.ts_local)].user_id.dropna().astype(int)) | set(authors26)
res['coverage_any_activity'] = len(act_users)

# ---- owner example (the person asking: wikidot account 'AndyBlocker') ----
me = u[u.name.fillna('').str.lower() == 'andyblocker']
if len(me):
    uid = int(me.user_id.iloc[0])
    mv = vv[(vv.uid == uid) & (vv.dir != 0)]
    ex = dict(user_id=uid, votes_2026=len(mv), up=int((mv.dir > 0).sum()),
              old_share=float((mv.pub < '2026-01-01').mean()) if len(mv) else None,
              oldest=str(mv.sort_values('pub').pub.iloc[0]) if len(mv) else None,
              vote_days=int(mv.d.nunique()),
              early_spots=int(es.get(str(uid), 0)), mind_changes=int(ch.get(str(uid), 0)),
              forum_posts=int(posts.get(uid, 0)), first_responses=int(fr.get(uid, 0)),
              replies_received=int(recv.get(uid, 0)),
              works_2026=int((cre.creators == uid).sum()),
              supporters=int(sup.get(uid, 0)), cited_by_works=int(cited.get(uid, 0)),
              maint_pages=int(m.get(uid, 0)),
              revisions_2026=int((r[P26(r.ts_local)].user_id == uid).sum()))
    res['owner_example'] = ex

save('user', res)
import json
print(json.dumps(res, ensure_ascii=False, indent=1, default=str))
