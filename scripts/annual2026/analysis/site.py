"""Site-wide candidate metrics for the 2026 annual summary (exploration, read-only data)."""
import sys
import numpy as np
import pandas as pd
from scipy import stats
sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *  # noqa

p = load_pages()
v = load_votes()
r = load_revs()
f = load_forum()
u = load_users()
res = {}

# same-period window: Jan 1 .. Dec 14 (local) for both years
def in_period(ts, year):
    return (ts >= pd.Timestamp(f'{year}-01-01')) & (ts < pd.Timestamp(f'{year}-{END_MD}'))

# ---------- 0. headline, same period YoY ----------
head = {}
for yr in (2025, 2026):
    w = p[p.work & in_period(p.pub_local, yr)]
    va = v[in_period(v.d, yr)]
    vv = va[va.dir != 0]  # 方向 0 是取消投票的记录，不算一票
    rr = r[in_period(r.ts_local, yr)]
    ff = f[in_period(f.ts_local, yr)]
    nu = u[in_period(u.first_local, yr)]
    head[yr] = dict(
        works=len(w), originals=int(w.original.sum()), translations=int((~w.original).sum()),
        works_deleted=int(w.is_deleted.sum()),
        votes=len(vv), up=int((vv.dir > 0).sum()), down=int((vv.dir < 0).sum()), removals=int((va.dir == 0).sum()),
        voters=int(vv[~vv.anon].who.nunique()),
        revisions=len(rr), editors=int(rr.user_id.nunique()),
        forum_posts=len(ff), posters=int(ff.author_wid.nunique()),
        new_users=len(nu),
        authors=len({c for cs in w[w.original].creators for c in cs}),
        translators=len({c for cs in w[~w.original].creators for c in cs}),
    )
res['headline_same_period'] = head

# ---------- 1. translation wave ----------
tw = {}
for yr in (2025, 2026):
    w = p[p.work & ~p.original & ~p.is_deleted & in_period(p.pub_local, yr)]  # 和页面上的翻译总数一致，不含已删除的
    tw[yr] = dict(by_branch=w.branch.value_counts().head(12).to_dict(),
                  retranslation=int(w.tagset.apply(lambda s: '二次翻译' in s).sum()),
                  series10=int(w.tagset.apply(lambda s: 'crom:series-10' in s).sum()),
                  total=len(w))
    cc = pd.Series([c for cs in w.creators for c in cs]).value_counts()
    tw[yr]['translators'] = int(len(cc))
    tw[yr]['top5_share'] = float(cc.head(5).sum() / max(cc.sum(), 1))
    tw[yr]['top1_count'] = int(cc.iloc[0]) if len(cc) else 0
    jp = w[w.branch == 'jp']
    jc = pd.Series([c for cs in jp.creators for c in cs]).value_counts()
    tw[yr]['jp_translators'] = int(len(jc))
    tw[yr]['jp_top3_share'] = float(jc.head(3).sum() / max(jc.sum(), 1)) if len(jc) else 0
res['translation_wave'] = tw

# ---------- 2. survival of new works ----------
def survival(df, horizons=(1, 7, 30, 90)):
    out = {}
    for h in horizons:
        eligible = df[df.pub_local <= CUTOFF - pd.Timedelta(days=h)]
        dead = eligible.is_deleted & (eligible.days_alive <= h)
        k, n = int(dead.sum()), len(eligible)
        out[f'deleted_within_{h}d'] = dict(k=k, n=n, rate=k / n if n else None, ci=wilson(k, n))
    dd = df[df.is_deleted & df.days_alive.notna()]
    out['median_days_to_delete'] = float(dd.days_alive.median()) if len(dd) else None
    out['median_days_to_delete_ci'] = boot_ci(dd.days_alive.values)
    out['share_deleted_within_3d_of_deleted'] = float((dd.days_alive <= 3).mean()) if len(dd) else None
    return out

surv = {}
for yr in (2025, 2026):
    w = p[p.work & in_period(p.pub_local, yr)]
    surv[yr] = {k: survival(w[w.kind == k]) for k in ('original', 'translation')}
    surv[yr]['all'] = survival(w)
# deletion rate by cat for 2026 originals
w26 = p[p.work & in_period(p.pub_local, 2026)]
surv['by_cat_2026_original'] = (w26[w26.original].groupby('cat').is_deleted.agg(['sum', 'count'])
                                 .assign(rate=lambda d: d['sum'] / d['count']).round(3).to_dict('index'))
res['survival'] = surv

# ---------- 3. archaeology: votes on old pages ----------
pub = p.set_index('page_id').pub_local
arch = {}
for yr in (2025, 2026):
    vv = v[in_period(v.d, yr) & (v.dir != 0)].copy()
    vv['pub_y'] = vv.page_id.map(pub).dt.year
    vv = vv[vv.pub_y.notna()]
    share_old = float((vv.pub_y < yr).mean())
    arch[yr] = dict(n=len(vv), share_votes_on_pre_year_pages=share_old,
                    share_on_pages_5y_older=float((vv.pub_y <= yr - 5).mean()),
                    by_pub_year={int(k): int(c) for k, c in vv.pub_y.value_counts().sort_index().items()})
vv = v[in_period(v.d, 2026) & (v.dir != 0)].copy()
vv['pub'] = vv.page_id.map(pub)
old = vv[vv.pub < pd.Timestamp('2020-01-01')]
g = old.groupby('page_id').agg(votes=('dir', 'size'), net=('dir', 'sum'))
g = g.join(p.set_index('page_id')[['title', 'slug', 'pub_local', 'rating']]).sort_values('votes', ascending=False)
arch['revived_pre2020_top'] = g.head(10).reset_index().assign(pub_local=lambda d: d.pub_local.astype(str)).to_dict('records')
oldest = vv.sort_values('pub').iloc[0]
arch['oldest_page_voted'] = dict(page_id=int(oldest.page_id), pub=str(oldest.pub),
                                 title=p.set_index('page_id').title.get(oldest.page_id))
res['archaeology'] = arch

# ---------- 4. first-week law (2025 works: matured ~1 year) ----------
vw = v[v.dir != 0].merge(p[['page_id', 'pub_local', 'work', 'is_deleted', 'rating', 'kind']], on='page_id')
vw = vw[vw.work & in_period(vw.pub_local, 2025) & ~vw.is_deleted]
vw['age'] = (vw.d - vw.pub_local.dt.normalize()).dt.days
# use last vote per (page, who) as final state; first appearance for timing
first = vw.sort_values('d').groupby(['page_id', 'who']).first().reset_index()
tot = first.groupby('page_id').size()
wk1 = first[first.age <= 7].groupby('page_id').size().reindex(tot.index, fill_value=0)
m30 = first[first.age <= 30].groupby('page_id').size().reindex(tot.index, fill_value=0)
mask = tot >= 10
share7 = (wk1 / tot)[mask]
share30 = (m30 / tot)[mask]
# net at day 7 using direction of first vote (approx) vs current rating
net7 = first[first.age <= 7].groupby('page_id').dir.sum().reindex(tot.index, fill_value=0)[mask]
cur = p.set_index('page_id').rating.reindex(net7.index)
rho, pval = stats.spearmanr(net7, cur)
rng = np.random.default_rng(1)
idx = np.arange(len(net7))
bs = []
for _ in range(1000):
    s = rng.choice(idx, len(idx))
    bs.append(stats.spearmanr(net7.values[s], cur.values[s])[0])
res['first_week_law_2025_works'] = dict(
    n_pages=int(mask.sum()),
    median_share_votes_first_7d=float(share7.median()), ci=boot_ci(share7.values),
    median_share_votes_first_30d=float(share30.median()), ci30=boot_ci(share30.values),
    spearman_net7_vs_current=float(rho), spearman_ci=[float(np.quantile(bs, .025)), float(np.quantile(bs, .975))],
    note='correlation only; votes are day-granular')

# ---------- 5. mind changes (vote flips) in 2026 ----------
vs = v.sort_values(['page_id', 'who', 'd'])
vs['prev'] = vs.groupby(['page_id', 'who']).dir.shift()
ch = vs[in_period(vs.d, 2026) & vs.prev.notna() & (vs.prev != vs.dir)]
kinds = (ch.prev.astype(int).astype(str) + '→' + ch.dir.astype(str)).value_counts().to_dict()
voters26 = v[in_period(v.d, 2026) & ~v.anon].who.nunique()
changers = ch[~ch.anon].who.nunique()
res['mind_changes_2026'] = dict(transitions=kinds, total=int(len(ch)), changers=int(changers), voters=int(voters26),
                                share_voters_changed=changers / voters26, ci=wilson(changers, voters26))

# ---------- 6. calendar: spring festival & golden week effects ----------
daily = v[(v.d >= '2025-01-01') & (v.d < CUTOFF)].groupby('d').size()
cal = {}
for yr, sf in SPRING_FESTIVAL.items():
    base = daily[(daily.index >= sf - pd.Timedelta(days=35)) & (daily.index < sf - pd.Timedelta(days=7))]
    fest = daily[(daily.index >= sf - pd.Timedelta(days=1)) & (daily.index <= sf + pd.Timedelta(days=7))]
    cal[f'spring_{yr}'] = dict(festival_mean=float(fest.mean()), baseline_mean=float(base.mean()), ratio=float(fest.mean() / base.mean()))
for yr in (2025, 2026):
    gw = daily[(daily.index >= f'{yr}-10-01') & (daily.index <= f'{yr}-10-07')]
    base = daily[(daily.index >= f'{yr}-09-01') & (daily.index <= f'{yr}-09-28')]
    cal[f'golden_week_{yr}'] = dict(mean=float(gw.mean()), baseline=float(base.mean()), ratio=float(gw.mean() / base.mean()))
d26 = daily[daily.index.year == 2026]
cal['busiest_days_2026'] = {str(k.date()): int(c) for k, c in d26.sort_values(ascending=False).head(5).items()}
cal['quietest_days_2026_excl_artifacts'] = {str(k.date()): int(c) for k, c in d26.drop([pd.Timestamp('2026-02-28'), pd.Timestamp('2026-07-14'), pd.Timestamp(AS_OF)], errors='ignore').sort_values().head(5).items()}
cal['dow_votes_2026'] = d26.groupby(d26.index.dayofweek).mean().round(0).to_dict()
res['calendar'] = cal

# ---------- 7. contests ----------
ct = {}
w26 = p[p.work & in_period(p.pub_local, 2026)]
contest_tags = sorted({t for s in w26.tagset for t in s if ('2026' in t and ('竞赛' in t or '征文' in t or '家具城' in t or '电竞' in t))})
for t in contest_tags:
    x = w26[w26.tagset.apply(lambda s: t in s)]
    if len(x) < 5:
        continue
    live = x[~x.is_deleted]
    ct[t] = dict(entries=len(x), live=len(live), deleted=int(x.is_deleted.sum()),
                 median_rating_live=float(live.rating.median()) if len(live) else None,
                 authors=len({c for cs in x.creators for c in cs}),
                 first=str(x.pub_local.min().date()), last=str(x.pub_local.max().date()))
non = w26[w26.original & ~w26.tagset.apply(lambda s: any(t in s for t in contest_tags))]
con = w26[w26.original & w26.tagset.apply(lambda s: any(t in s for t in contest_tags))]
ct['_compare_originals'] = dict(
    contest=dict(n=len(con), deleted_rate=float(con.is_deleted.mean()), median_rating_live=float(con[~con.is_deleted].rating.median())),
    non_contest=dict(n=len(non), deleted_rate=float(non.is_deleted.mean()), median_rating_live=float(non[~non.is_deleted].rating.median())))
res['contests'] = ct

# ---------- 8. newcomer funnel ----------
nu = u[in_period(u.first_local, 2026)].copy()
vot26 = v[in_period(v.d, 2026) & ~v.anon].groupby('who').size()
nu['votes26'] = nu.user_id.astype(str).map(vot26).fillna(0)
wid2uid = u.dropna(subset=['wid']).set_index(u.dropna(subset=['wid']).wid.astype(int)).user_id
f26 = f[in_period(f.ts_local, 2026)].copy()
f26['uid'] = f26.author_wid.map(wid2uid)
posts26 = f26.groupby('uid').size()
nu['posts26'] = nu.user_id.map(posts26).fillna(0)
# creators of 2026 works
cre26 = pd.Series([c for cs in w26.creators for c in cs]).value_counts()
nu['works26'] = nu.user_id.map(cre26).fillna(0)
# months active (votes or posts or revisions)
act = pd.concat([
    v[in_period(v.d, 2026) & ~v.anon][['who', 'd']].rename(columns={'who': 'uid', 'd': 't'}).assign(uid=lambda d: d.uid.astype(int)),
    f26[['uid', 'ts_local']].dropna().rename(columns={'ts_local': 't'}),
    r[in_period(r.ts_local, 2026)][['user_id', 'ts_local']].dropna().rename(columns={'user_id': 'uid', 'ts_local': 't'}),
])
act['m'] = act.t.dt.month
months = act.groupby('uid').m.nunique()
nu['months_active'] = nu.user_id.map(months).fillna(0)
jan_jun = nu[nu.first_local < '2026-07-01']
res['newcomers_2026'] = dict(
    n=len(nu), first_type=nu.first_type.value_counts().to_dict(),
    voted_10plus=int((nu.votes26 >= 10).sum()), posted_forum=int((nu.posts26 > 0).sum()),
    created_work=int((nu.works26 > 0).sum()),
    h1_cohort=len(jan_jun), h1_active_3plus_months=int((jan_jun.months_active >= 3).sum()),
    h1_active_3plus_months_rate=float((jan_jun.months_active >= 3).mean()),
    h1_ci=wilson(int((jan_jun.months_active >= 3).sum()), len(jan_jun)))
# debut authors: first-ever work in 2026
allw = p[p.work].explode('creators').dropna(subset=['creators'])
first_work = allw.sort_values('pub_local').groupby('creators').first()
debut = first_work[in_period(first_work.pub_local, 2026)]
res['debut_authors_2026'] = dict(
    n=len(debut), originals=int(debut.original.sum()), translations=int((~debut.original).sum()),
    debut_deleted_rate=float(debut.is_deleted.mean()), ci=wilson(int(debut.is_deleted.sum()), len(debut)),
    veteran_works_deleted_rate=float(w26[~w26.page_id.isin(debut.page_id)].is_deleted.mean()),
    debut_original_median_rating_live=float(debut[debut.original & ~debut.is_deleted].rating.median()))

# ---------- 9. discussion ----------
fd = f26[f26.thread_page_id.notna()]
c26 = fd.groupby('thread_page_id').size()
wl = w26[~w26.is_deleted].copy()
wl['posts26'] = wl.page_id.map(c26).fillna(0)
wl['votes'] = wl.vote_count
q = wl[wl.votes >= 30].copy()
q['talk_ratio'] = q.posts26 / q.votes
res['discussion'] = dict(
    by_category=f26.cat.value_counts().head(10).to_dict(),
    works_live_2026=len(wl), zero_comment_share=float((wl.posts26 == 0).mean()),
    median_posts=float(wl.posts26.median()),
    most_discussed=wl.sort_values('posts26', ascending=False).head(5)[['title', 'slug', 'posts26', 'rating']].to_dict('records'),
    highest_talk_ratio=q.sort_values('talk_ratio', ascending=False).head(5)[['title', 'slug', 'posts26', 'votes', 'rating']].to_dict('records'),
    hour_of_posts=f26.ts_local.dt.hour.value_counts().sort_index().to_dict())

# ---------- 10. critique forum -> publish (correlation) ----------
crit = f26[f26.cat == '帮助：草稿与批判']
crit_authors = set(crit.thread_author_wid.dropna().astype(int).map(wid2uid).dropna().astype(int))
o26 = w26[w26.original].copy()
o26['crit'] = o26.creators.apply(lambda cs: any(c in crit_authors for c in cs))
res['critique_vs_outcome'] = dict(
    critique_thread_starters=len(crit_authors),
    originals_by_critiqued_authors=int(o26.crit.sum()), originals_other=int((~o26.crit).sum()),
    deleted_rate_crit=float(o26[o26.crit].is_deleted.mean()), ci_crit=wilson(int(o26[o26.crit].is_deleted.sum()), int(o26.crit.sum())),
    deleted_rate_other=float(o26[~o26.crit].is_deleted.mean()), ci_other=wilson(int(o26[~o26.crit].is_deleted.sum()), int((~o26.crit).sum())),
    median_rating_live_crit=float(o26[o26.crit & ~o26.is_deleted].rating.median()),
    median_rating_live_other=float(o26[~o26.crit & ~o26.is_deleted].rating.median()),
    note='author-level proxy (author started any critique thread in 2026); correlation, confounded by experience')

# ---------- 11. citations ----------
refs = pd.read_csv(os.path.join(DS, 'refs_cur.csv.gz'))
refs['t'] = refs.target.str.lower().str.replace(r'^/', '', regex=True).str.replace(r'^https?://scp-wiki-cn\.wikidot\.com/', '', regex=True)
slug2pid = p[~p.is_deleted].drop_duplicates('slug').set_index('slug').page_id
refs['tpid'] = refs.t.map(slug2pid)
refs = refs.dropna(subset=['tpid'])
refs['tpid'] = refs.tpid.astype(int)
refs = refs[refs.src_page_id != refs.tpid].drop_duplicates(['src_page_id', 'tpid'])
src26 = set(w26[~w26.is_deleted].page_id)
works_all = set(p[p.work].page_id)
from26 = refs[refs.src_page_id.isin(src26) & refs.tpid.isin(works_all)]
top_t = from26.tpid.value_counts().head(12)
tp = p.set_index('page_id')
res['citations'] = dict(
    works_2026_live=len(src26), works_citing_other_works=int(from26.src_page_id.nunique()),
    most_cited_by_2026_works=[dict(title=tp.title.get(i), slug=tp.slug.get(i), year=int(tp.y.get(i)), n=int(c)) for i, c in top_t.items()],
    cited_pub_year_dist=from26.tpid.map(tp.y).value_counts().sort_index().astype(int).to_dict())
inc = refs[refs.tpid.isin(src26) & refs.src_page_id.isin(works_all)].tpid.value_counts().head(8)
res['citations']['most_cited_2026_works'] = [dict(title=tp.title.get(i), slug=tp.slug.get(i), n=int(c)) for i, c in inc.items()]

# ---------- 12. art & SCP-CN numbering ----------
art = {}
for yr in (2024, 2025, 2026):
    w = p[p.work & in_period(p.pub_local, yr)]
    art[yr] = int((w.cat == 'art').sum())
res['art_by_year'] = art
cn = w26[w26.original & w26.slug.str.match(r'^scp-cn-\d+$')].copy()
cn['num'] = cn.slug.str.extract(r'(\d+)$')[0].astype(int)
res['scp_cn_numbers_2026'] = dict(n=len(cn), live=int((~cn.is_deleted).sum()), min=int(cn.num.min()), max=int(cn.num.max()),
                                  by_thousand=cn.groupby(cn.num // 1000).size().to_dict())

# ---------- 13. writing clock (revisions, real timestamps) — only for contrast with 2025 ----------
pc = r[in_period(r.ts_local, 2026) & (r.type == 'PAGE_CREATED')]
res['publish_clock_2026'] = dict(hour=pc.ts_local.dt.hour.value_counts().sort_index().to_dict(),
                                 share_00_05=float((pc.ts_local.dt.hour < 6).mean()), n=len(pc))

save('site', res)
import json
print(json.dumps(res, ensure_ascii=False, indent=1, default=str)[:20000])
