"""Generate the 2026 annual-summary DEMO data for the BFF route /api/annual-summary/2026/...

Output: out/annual2026/{site.json, meta.json, users/<wikidotId>.json}
Window: 2026-01-01 .. A26_AS_OF (local), dedup rules from common.py.
Site numbers come straight from out/metrics.json (already verified); per-user numbers are computed here.
"""
import sys
import os
import json
import collections
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa
from images import avatar_wall, custom_avatars, pick_images
from extras import site_extras, user_extras
from visuals import kwic, links, reps, slot_grid, trending, works_txt
from features import site_features
import kw_case
import scenes
from share import share_extras
from ties import tie_extras

DEST = os.path.join(OUT, os.environ.get('A26_DEST', 'annual2026'))
os.makedirs(os.path.join(DEST, 'users'), exist_ok=True)
M = json.load(open(os.path.join(OUT, 'metrics.json')))
site, site2, ver, chk, usr = M['site'], M['site2'], M['verify'], M['checks'], M['user']
START, END = pd.Timestamp('2026-01-01'), CUTOFF
P26 = lambda ts: (ts >= START) & (ts < END)

p = load_pages(); v = load_votes(); r = load_revs(); f = load_forum(); u = load_users()
pi = p.set_index('page_id')
u = u.dropna(subset=['wid']).copy(); u['wid'] = u.wid.astype(int)
uid2wid = u.set_index('user_id').wid
uid2name = u.set_index('user_id').name
wid2uid = u.set_index('wid').user_id
first_local = u.set_index('user_id').first_local
first_type = u.set_index('user_id').first_type
first_approx = u.set_index('user_id').first_approx

ALT = {int(a): str(b).strip() for a, b in pd.read_csv(os.path.join(DS, 'alt_titles.csv.gz')).itertuples(index=False)}
def person_of(c):
    w_ = uid2wid.get(c)
    return dict(name=str(uid2name.get(c, '?')), wid=int(w_) if w_ is not None and not pd.isna(w_) else None)
def names(cs):
    return [person_of(c) for c in cs][:3]
def who(cs):
    """一行小字用的署名"""
    return '、'.join(person_of(c)['name'] for c in cs[:3]) + (f' 等 {len(cs)} 人' if len(cs) > 3 else '')
def credit(pid):
    """署名：前 3 位 + 总人数（超过 3 位时）；SCP 编号页附上副标题"""
    cs, a = pi.creators[pid], ALT.get(int(pi.wid[pid]))
    d = dict(authors=names(cs))
    if len(cs) > 3: d['na'] = len(cs)
    if a and a != pi.title[pid] and str(pi.title[pid]).upper().startswith('SCP-'): d['sub'] = a
    return d
def ref_row(pid):
    return dict(title=pi.title[pid], wid=int(pi.wid[pid]), year=int(pi.pub_local[pid].year), kind=pi.kind[pid], **credit(pid))

def day_idx(ts):
    """发帖和编辑落在哪一天：和投票一样按 UTC 日期；元旦 0 点到 8 点（UTC 还在去年）算 1 月 1 日"""
    return ((ts - pd.Timedelta(hours=8)).dt.normalize() - START).dt.days.clip(lower=0)

# ---------------- site.json ----------------
H25, H26 = site['headline_same_period']['2025'], site['headline_same_period']['2026']
daily = v[P26(v.d) & (v.dir != 0)].groupby('d').agg(votes=('page_id', 'size'), voters=('who', 'nunique')).reindex(pd.date_range(START, CUTOFF - pd.Timedelta(days=1)), fill_value=0)
# 2026-04-04 那次写错日期的抓取里，去掉 581 票重复后，还有约 710 票只有这一份记录、无法逐票核对。同批能核对的
# 961 票里 581 票（60%）实际属于更早的日期，按这个比例把 430 票从 4 日挪到 3 日。只影响每日曲线，不影响总数；
# 4 日真实值在 1,893–2,606 之间，无论怎么估都低于 11 月 15 日的 2,656。
APR4_MOVE = 430
daily.loc['2026-04-04', 'votes'] -= APR4_MOVE
daily.loc['2026-04-03', 'votes'] += APR4_MOVE
# 爬虫断档的两天，票都记到了次日：把两天的合计平摊，曲线上不出现假的谷和峰，总数不变
for g in ('2026-02-28', '2026-07-14'):
    pair = [pd.Timestamp(g), pd.Timestamp(g) + pd.Timedelta(days=1)]
    t = int(daily.loc[pair, 'votes'].sum())
    print('gap', g, daily.loc[pair, 'votes'].tolist(), '->', [t // 2, t - t // 2])
    daily.loc[pair, 'votes'] = [t // 2, t - t // 2]
TW = site['translation_wave']; LIVE = site2['live_works_yoy']
arch = site['archaeology']
_v26 = v[P26(v.d) & (v.dir != 0)]
_pt = _v26.groupby(['d', 'page_id']).size()
top_days = []
for d_, n_ in daily.votes.sort_values(ascending=False).head(3).items():
    g_ = _pt.loc[d_].sort_values(ascending=False)
    pid_ = int(g_.index[0])
    top_days.append(dict(day=int((d_ - START).days), votes=int(n_), pages=int(len(g_)), title=pi.title.get(pid_), wid=int(pi.wid.get(pid_)), n=int(g_.iloc[0]),
                         published=int(((p.pub_local.dt.normalize() == d_) & p.work).sum()), **credit(pid_)))

def page_ref(slug):
    q = p[(p.slug == slug) & ~p.is_deleted]
    return ref_row(int(q.page_id.iloc[0]))

evergreen = [dict(votes=int(x['votes']), **page_ref(x['slug']))
             for x in arch['revived_pre2020_top'] if x['slug'] != 'main'][:6]
PICKS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'picks.json'), encoding='utf-8'))
# 竞赛：电竞子赛道并入电子游戏竞赛；正式名称、起止日期、海报取自各竞赛的中心页（picks.json）
CONTEST = {x['tag']: x for x in PICKS['contests']}
def contest_key(t):
    return '2026电子游戏竞赛' if t.startswith('_2026电竞') else t
w26c = p[p.work & P26(p.pub_local) & p.original].copy()  # 只算原创参赛作品
w26c['ctags'] = w26c.tagset.apply(lambda s: sorted({contest_key(t) for t in s if '2026' in t and ('竞赛' in t or '征文' in t or '家具城' in t or '电竞' in t)}))
ce = w26c.explode('ctags').dropna(subset=['ctags'])
contests = []
for tag, g in ce.groupby('ctags'):
    if len(g) < 10:
        continue
    live = g[~g.is_deleted]
    if tag not in CONTEST:  # 新出现的竞赛标签：先用投稿时间的 P10–P90 顶着，提醒补进 picks.json
        print('contest without official info', tag, len(g))
    c_ = CONTEST.get(tag) or dict(name=tag.replace('2026', ''), start=str(g.pub_local.quantile(0.1).date()), end=str(g.pub_local.quantile(0.9).date()), hub=None)
    contests.append(dict(tag=tag, name=c_['name'], entries=len(g), hub=c_['hub'], **{k: c_[k] for k in ('poster', 'pos') if k in c_},
                         authors=len({c for cs in g.creators for c in cs}), first=c_['start'], last=c_['end'],
                         median=float(live.rating.median()) if len(live) else None))
contests.sort(key=lambda x: x['first'])
fr = site2['forum_response']
buzz = {x['gram']: x for x in M['buzzwords']['top']}
KW_SITE = json.load(open(os.path.join(OUT, 'kw', 'kw_site.json')))
KW_USER = json.load(open(os.path.join(OUT, 'kw', 'kw_user.json')))
KW_SITE, KW_USER = kw_case.restore(KW_SITE, KW_USER)
CIT = ver['citations_clean']
VOTE_FLOW, NEW_FLOW, FIRST = scenes.vote_flow(p, v, u), scenes.newcomer_flow(p, v, f, r, u), scenes.first_works(p)
EXPO = ver['exposure_aligned_votes']
bname = dict(en='英语', jp='日语', ko='韩语', fr='法语', de='德语', vn='越南语', pl='波兰语', ru='俄语')

SITE = dict(
    v=1, year=2026, asOf=AS_OF, build=int(pd.Timestamp.now().timestamp()), demo=True,
    totals=dict(
        votes=[H25['votes'], H26['votes']], voters=[H25['voters'], H26['voters']],
        revisions=[H25['revisions'], H26['revisions']], editors=[H25['editors'], H26['editors']],
        posts=[H25['forum_posts'], H26['forum_posts']], posters=[H25['posters'], H26['posters']],
        newUsers=[H25['new_users'], H26['new_users']],
        liveOriginals=[LIVE['2025']['live_originals'], LIVE['2026']['live_originals']],
        liveTranslations=[LIVE['2025']['live_translations'], LIVE['2026']['live_translations']]),
    calendar=dict(start='2026-01-01', votes=[int(x) for x in daily.votes], voters=[int(x) for x in daily.voters],
                  topDays=top_days,
                  notes={'2026-02-28': '爬虫断档，当天的票记到了次日', '2026-07-14': '爬虫断档，当天的票记到了次日',
                         '2026-11-15': '新人竞赛的艺术作品集中发布'}),
    translation=dict(branches=[dict(key=b, label=bname[b], y2025=TW['2025']['by_branch'].get(b, 0), y2026=TW['2026']['by_branch'].get(b, 0)) for b in bname],
                     series10=[TW['2025']['series10'], TW['2026']['series10']], retranslation=[TW['2025']['retranslation'], TW['2026']['retranslation']],
                     translators=[TW['2025']['translators'], TW['2026']['translators']], jpTop3Share=TW['2026']['jp_top3_share']),
    exposure=dict(original=dict(median=EXPO['original']['median_votes_30d'], n=EXPO['original']['n'], ci=EXPO['original']['ci']),
                  translation=dict(median=EXPO['translation']['median_votes_30d'], n=EXPO['translation']['n'], ci=EXPO['translation']['ci'])),
    voteFlow=VOTE_FLOW, cohortRecentShare=ver['cohort_denominator']['share_2025_2026_cohorts_of_all'],
    archive=dict(byYear=[dict(year=int(k), votes=x) for k, x in arch['2026']['by_pub_year'].items()],
                 oldShare=arch['2026']['share_votes_on_pre_year_pages'], oldShare2025=arch['2025']['share_votes_on_pre_year_pages'],
                 fiveYearShare=arch['2026']['share_on_pages_5y_older'], evergreen=evergreen),
    newcomers=dict(n=site['newcomers_2026']['n'], flow=NEW_FLOW, posted=usr['u_newcomer_journey']['reached_forum'],
                   wrote=usr['u_newcomer_journey']['reached_work'], daysToWork=usr['u_newcomer_journey']['median_days_to_work']),
    forum=dict(response=[dict(section=k, rate=x['replied_7d'], ci=x['ci7'], n=x['n_eligible'], waitH=x['median_wait_h']) for k, x in fr.items() if k != '新人报到区'],
               hours=[int(site['discussion']['hour_of_posts'].get(str(h), 0)) for h in range(24)],
               critique=dict(rate=fr['帮助：草稿与批判']['replied_7d'], waitH=fr['帮助：草稿与批判']['median_wait_h'], unanswered=fr['帮助：草稿与批判']['never_replied'])),
    contests=contests,
    contestStrata=dict(veteran=[chk['contest_stratified']['debut=False,contest=True']['deleted'], chk['contest_stratified']['debut=False,contest=False']['deleted']],
                       debut=[chk['contest_stratified']['debut=True,contest=True']['deleted'], chk['contest_stratified']['debut=True,contest=False']['deleted']]),
    firstWorks=dict(**FIRST, debutAuthors=site['debut_authors_2026']['n'], reposted=chk['delete_repost_same_title_60d']['reposted']),
    cwWords=[dict(word=g, authors=buzz[g]['authors26']) for g in ['虐待儿童', '性露骨', '性侵害', '自我伤害'] if g in buzz],
    citations=dict(citing=CIT['citing_others_work'], works=CIT['works_2026_live'],
                   classics=[dict(n=x['n'], **page_ref(x['slug'])) for x in CIT['top_targets'][:6]],
                   new=[dict(n=x['n'], **page_ref(x['slug'])) for x in CIT['most_cited_2026_works'][:5]]),
    maintenance=dict(maintainers=site2['maintenance']['maintainers'], works=site2['maintenance']['works_touched_by_others']),
)


# ---------- 基础统计：作品构成、类别、年度高分、封面马赛克（2026 发布、没有删除） ----------
CAT_ORDER = [('scp', 'SCP'), ('tale', '故事'), ('goi', 'GoI 格式'), ('wanderers', '被放逐者的图书馆'), ('art', '艺术作品'), ('article', '文章')]
live26 = p[p.work & P26(p.pub_local) & ~p.is_deleted & p.cat.isin([c for c, _ in CAT_ORDER])].copy()
IMG = pick_images(live26.page_id, skip=PICKS['imageSkip'])
print('works with image', len(IMG), '/', len(live26))
def work_row(r):
    d = dict(title=r.title, wid=int(r.wid), rating=int(r.rating), kind=r.kind, cat=r.cat, **credit(r.page_id))
    if r.page_id in IMG: d['img'] = IMG[r.page_id]
    return d
SITE['composition'] = [dict(cat=c, label=l, orig=int(((live26.cat == c) & live26.original).sum()), transl=int(((live26.cat == c) & ~live26.original).sum())) for c, l in CAT_ORDER]
cats = {}
for c, l in CAT_ORDER:
    g = live26[live26.cat == c]
    m = g.pub_local.dt.month
    d = dict(label=l, n=len(g), orig=int(g.original.sum()), transl=int((~g.original).sum()),
             median=float(g.rating.median()) if len(g) else None, mean=float(g.rating.mean()) if len(g) else None,
             monthly=[[int(((m == k) & g.original).sum()), int(((m == k) & ~g.original).sum())] for k in range(1, 13)],
             top=[work_row(r) for r in g.sort_values(['rating', 'page_id'], ascending=[False, True]).head(5).itertuples()])
    go_ = g[g.original].explode('creators').dropna(subset=['creators'])
    au = go_.groupby('creators').agg(works=('page_id', 'size'), rating=('rating', 'sum')).sort_values(['rating', 'works'], ascending=False).head(5)
    d['authors'] = [dict(**names((int(i),))[0], works=int(x.works), rating=int(x.rating)) for i, x in au.iterrows()]
    gt = g[~g.original].explode('creators').dropna(subset=['creators'])
    tr = gt.groupby('creators').agg(works=('page_id', 'size'), rating=('rating', 'sum')).sort_values(['works', 'rating'], ascending=False).head(3)
    d['translators'] = [dict(**names((int(i),))[0], works=int(x.works), rating=int(x.rating)) for i, x in tr.iterrows()]
    if c == 'scp':
        d['objectClass'] = scenes.object_class(g)
    cats[c] = d
SITE['categories'] = cats
SITE['topWorks'] = dict(original=[work_row(r) for r in live26[live26.original].sort_values(['rating', 'page_id'], ascending=[False, True]).head(6).itertuples()],
                        translation=[work_row(r) for r in live26[~live26.original].sort_values(['rating', 'page_id'], ascending=[False, True]).head(6).itertuples()])
code = {c: i for i, (c, _) in enumerate(CAT_ORDER)}
# 按月分组（'|' 分隔 12 段），组内按类别顺序、原创在前排列：前端画成"方块柱状图"
ms = live26.assign(m=live26.pub_local.dt.month, ci=live26.cat.map(code), k=(~live26.original).astype(int)).sort_values(['m', 'ci', 'k'])
SITE['mosaic'] = '|'.join(''.join((str(c) if k == 0 else 'abcdef'[c]) for c, k in zip(g.ci, g.k)) for _, g in ms.groupby('m'))

SITE['extra'] = site_extras(p, v, f, u, ref_row)
SITE['features'] = site_features(live26, work_row, person_of, who)
_rows = {r.page_id: r for r in live26.itertuples()}
row_of = lambda pid: work_row(_rows[pid]) if pid in _rows else None
SITE['slots'] = slot_grid(p, SITE['extra']['slots']['start'], who)
SITE['slotSubs'] = {str(x[0]): ALT[x[1]] for x in SITE['slots'] if x[1] in ALT}
_txt = works_txt(live26)
SITE['kwic'] = kwic(live26, _txt, KW_SITE['works']['wall'][0][0], PICKS['kwic'], work_row)
_animal = {scenes.ANIMAL_NAME[e]: yes for e, yes, _ in scenes.ANIMAL}
SITE['reps'] = dict(animals=reps(live26, _txt, PICKS['reps']['animals'], _animal.__getitem__, work_row), words=reps(live26, _txt, PICKS['reps']['words'], str, work_row))
SITE['links'] = links(p, live26, ref_row)
SITE['inWorks'] = scenes.in_works(live26, who, work_row)
SITE['coauthors'] = scenes.coauthors(live26, person_of, work_row)
SITE['trending'] = trending(p, live26, PICKS['words'], work_row, row_of)
# 每场竞赛分数最高的参赛作品
_ce = ce[~ce.is_deleted].sort_values(['rating', 'page_id'], ascending=[False, True])
for c_ in SITE['contests']:
    r_ = next(_ce[_ce.ctags == c_['tag']].itertuples(), None)
    if r_ is not None:
        c_['top'] = work_row(r_)

SITE['kw'] = KW_SITE
import sys as _sys
if '--site-only' in _sys.argv:
    _old = json.load(open(os.path.join(DEST, 'site.json')))
    SITE['userCount'] = _old.get('userCount', 0); SITE['rankN'] = _old.get('rankN', {})
    json.dump(SITE, open(os.path.join(DEST, 'site.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    from user_dist import patch as _ud; _ud(DEST)
    print('site only'); raise SystemExit(0)

# ---------------- per-user ----------------
vv = v[P26(v.d) & ~v.anon].copy()
vv['uid'] = vv.who.astype(int)
vv['di'] = (vv.d - START).dt.days
vv['pub_y'] = vv.page_id.map(pi.pub_local).dt.year
vv['work'] = vv.page_id.map(pi.work).fillna(False).astype(bool)
vv['kind'] = vv.page_id.map(pi.kind)
vv['cat'] = vv.page_id.map(pi.cat)
vn = vv[vv.dir != 0]

ff = f[P26(f.ts_local)].copy()
ff['uid'] = ff.author_wid.map(wid2uid)
ff = ff.dropna(subset=['uid']); ff['uid'] = ff.uid.astype(int)
ff['di'] = day_idx(ff.ts_local)
rr = r[P26(r.ts_local) & r.user_id.notna()].copy()
rr['uid'] = rr.user_id.astype(int); rr['di'] = day_idx(rr.ts_local)

# calendar per user
cal = pd.concat([vv[vv.dir != 0][['uid', 'di']], ff[['uid', 'di']], rr[['uid', 'di']]])
calc = cal.groupby(['uid', 'di']).size()

# forum: first responses & replies received
th = f.sort_values(['ts_local', 'post_id']).groupby('thread_id').first()[['ts_local', 'author_wid']]
fo = f.merge(th[['author_wid']].rename(columns={'author_wid': 'op'}), left_on='thread_id', right_index=True)
fo = fo[fo.author_wid != fo.op]
first_resp = fo.sort_values(['ts_local', 'post_id']).groupby('thread_id').first()
first_resp = first_resp[P26(first_resp.ts_local)]
fresp = first_resp.author_wid.map(wid2uid).dropna().astype(int).value_counts()
par = f.set_index('post_id').author_wid
rep = ff[ff.parent_id.notna()].copy(); rep['to'] = rep.parent_id.map(par)
rep = rep[rep.to.notna() & (rep.to != rep.author_wid)]
recv = rep.to.map(wid2uid).dropna().astype(int).value_counts()
threads_started = th[P26(th.ts_local)].author_wid.map(wid2uid).dropna().astype(int).value_counts()

# authors: 2026 works
w26 = p[p.work & P26(p.pub_local)]
cre = w26.explode('creators').dropna(subset=['creators']); cre['creators'] = cre.creators.astype(int)
upv = v[(v.dir > 0) & ~v.anon].merge(cre[['page_id', 'creators']], on='page_id')
upv = upv[upv.who.astype(int) != upv.creators]
upv['sup_new'] = upv.who.astype(int).map(first_local).ge(START)
sup = upv.groupby('creators').who.nunique()
supnew = upv.drop_duplicates(['creators', 'who']).groupby('creators').sup_new.mean()

# cited-by (cleaned): distinct other-author live 2026 works linking to the author's works（原创和翻译都算，与全站“引用”页一致）
refs = pd.read_csv(os.path.join(DS, 'refs_cur.csv.gz'))
refs['t'] = refs.target.str.lower().str.replace(r'^/', '', regex=True)
BAD = {'a', '<a', 'collapsible', 'module', 'include', 'hcell', 'div', 'span', 'image', 'size', 'tabview', 'iframe', 'html'}
refs = refs[~refs.t.isin(BAD)]
slug2pid = p[~p.is_deleted].drop_duplicates('slug').set_index('slug').page_id
refs['tpid'] = refs.t.map(slug2pid)
refs = refs.dropna(subset=['tpid']).astype({'tpid': int}).drop_duplicates(['src_page_id', 'tpid'])
hub = pi.tagset.apply(lambda s: '中心' in s or '导航' in s)
src = set(w26[~w26.is_deleted].page_id)
x = refs[refs.src_page_id.isin(src) & refs.tpid.isin(set(p[p.work].page_id) - set(hub[hub].index))].copy()
x['same'] = [bool(set(pi.creators.get(a, ())) & set(pi.creators.get(b, ()))) for a, b in zip(x.src_page_id, x.tpid)]
x = x[~x.same]
x['tcre'] = x.tpid.map(pi.creators)
cited = x.explode('tcre').dropna(subset=['tcre']).groupby('tcre').src_page_id.nunique()

# maintenance: SOURCE_CHANGED on others' works
mm = rr[(rr.type == 'SOURCE_CHANGED') & rr.page_id.isin(set(p[p.work].page_id))].copy()
mm['own'] = [uid in pi.creators.get(pid, ()) for pid, uid in zip(mm.page_id, mm.uid)]
maint = mm[~mm.own].groupby('uid').page_id.nunique()

# re-encounter
ev = pd.concat([
    vn.assign(t=vn.d, k='vote')[['uid', 'page_id', 't', 'k']],
    ff[ff.thread_page_id.notna()].assign(page_id=lambda d: d.thread_page_id.astype(int), t=lambda d: d.ts_local.dt.normalize(), k='post')[['uid', 'page_id', 't', 'k']],
    rr.assign(t=rr.ts_local.dt.normalize(), k='rev')[['uid', 'page_id', 't', 'k']]])
eg = ev.groupby(['uid', 'page_id']).agg(span=('t', lambda s: (s.max() - s.min()).days), ks=('k', lambda s: bool(set(s) & {'post', 'rev'})))
reenc = eg[(eg.span >= 30) & eg.ks].groupby(level=0).size()

# ---- 与别人的关系（只用 +1，不展示 -1） ----
def beat_map(x):
    """每个人比多少比例的同类用户（该项 ≥1 的人）做得多：严格小于他的人数 / 总人数"""
    return ((x.rank(method='min') - 1) / len(x)).to_dict()
beat_votes = beat_map(vn.groupby('uid').size())
beat_posts = beat_map(ff.groupby('uid').size())
beat_edits = beat_map(rr.groupby('uid').size())
beat_days = beat_map(calc.groupby(level=0).size())
has_wid = set(uid2wid.dropna().index)
def person(i, n):
    return dict(name=str(uid2name.get(i) or uid2wid.get(i)), wid=int(uid2wid.get(i)), n=int(n))
upw = vn[(vn.dir > 0) & vn.work][['uid', 'page_id']].drop_duplicates()
fa = upw.assign(c=upw.page_id.map(pi.creators)).explode('c').dropna(subset=['c'])
fa['c'] = fa.c.astype(int); fa = fa[(fa.c != fa.uid) & fa.c.isin(has_wid)]
fa = fa.groupby(['uid', 'c']).size().rename('n').reset_index().sort_values(['uid', 'n', 'c'], ascending=[True, False, True])
fav_authors = {k: [person(c, n) for c, n in zip(g.c, g.n)][:3] for k, g in fa[fa.n >= 3].groupby('uid')}
fn_ = upv.assign(w=upv.who.astype(int))[['creators', 'w', 'page_id']].drop_duplicates()
fn_ = fn_[fn_.w.isin(has_wid)].groupby(['creators', 'w']).size().rename('n').reset_index().sort_values(['creators', 'n', 'w'], ascending=[True, False, True])
CUSTOM = custom_avatars(uid2wid.dropna().loc[lambda s: s.index.isin(set(vn.uid))])
walls = {k: avatar_wall([(int(uid2wid.get(c)), uid2name.get(c) or uid2wid.get(c), n) for c, n in zip(g.w, g.n)], CUSTOM) for k, g in fn_.groupby('creators')}
fans = {k: [person(c, n) for c, n in zip(g.w, g.n)][:3] for k, g in fn_[fn_.n >= 3].groupby('creators')}
# 投票最像你的人：今年 +1 过的作品集合，按作品冷门程度加权（idf）的余弦相似度；双方各 ≥20 篇、重合 ≥10 篇，且两人 +1 数量相差不超过 3 倍
# （不限倍数时，什么都投的重度投票者会成为上百人的'最像'）
import scipy.sparse as sp
cnt = upw.groupby('uid').size(); elig = np.array(sorted(set(cnt[cnt >= 20].index) & has_wid))
um = {x: i for i, x in enumerate(elig)}
ue = upw[upw.uid.isin(um)]; pages_ = np.sort(ue.page_id.unique()); pm = {x: i for i, x in enumerate(pages_)}
ri, ci_ = ue.uid.map(um).to_numpy(), ue.page_id.map(pm).to_numpy()
B = sp.csr_matrix((np.ones(len(ue)), (ri, ci_)), shape=(len(elig), len(pages_)))
idf = np.log(len(elig) / np.asarray(B.sum(0)).ravel())
Wm = B @ sp.diags(idf); nr = np.sqrt(np.asarray(Wm.multiply(Wm).sum(1)).ravel()); nr[nr == 0] = 1
Wm = sp.diags(1 / nr) @ Wm
Sm = np.asarray((Wm @ Wm.T).todense()); Om = np.asarray((B @ B.T).todense())
np.fill_diagonal(Sm, -1); sz_ = cnt.loc[elig].to_numpy()
Sm[(Om < 10) | (np.maximum.outer(sz_, sz_) > 3 * np.minimum.outer(sz_, sz_))] = -1
bj = Sm.argmax(1)
twins = {int(elig[i]): dict(**person(int(elig[j]), Om[i, j]), sim=round(float(Sm[i, j]), 3)) for i, j in enumerate(bj) if Sm[i, j] > 0}
print('fav_authors', len(fav_authors), 'fans', len(fans), 'twin eligible', len(elig), 'twins', len(twins))

CATS = [('scp', 'SCP'), ('tale', '故事'), ('goi', 'GoI 格式'), ('wanderers', '被放逐者'), ('art', '艺术'), ('article', '文章')]
def bucket(y):
    if y >= 2026: return '2026'
    if y == 2025: return '2025'
    if y >= 2021: return '2021–2024'
    if y >= 2016: return '2016–2020'
    return '2015 及以前'
BUCKETS = ['2026', '2025', '2021–2024', '2016–2020', '2015 及以前']

EXTRA = user_extras(p, v, f, u, ref_row)
SHARE, SITE['rankN'], work_rank, han = share_extras(p, vn, calc.groupby(level=0).size(), ff.groupby('uid').size(), rr.groupby('uid').size(), ref_row, START, END)
vg = dict(tuple(vn.groupby('uid')))
fg = dict(tuple(ff.groupby('uid')))
rg = dict(tuple(rr.groupby('uid')))
cg = dict(tuple(cre.groupby('creators')))
# 换过账号、或作品后来才署到这个账号名下的人，最早作品会早于账号的首次活动：加入时间以作品为准
_fw = p[p.work].explode('creators').dropna(subset=['creators'])
first_work = _fw.groupby(_fw.creators.astype(int)).pub_local.min().to_dict()
n_fw = 0
users_all = set(vg) | set(fg) | set(rg) | set(cg)
TIES = tie_extras(p, v, users_all, ref_row, person, has_wid, IMG, START, END)
site_old_median = usr['u_archaeology']['old_share']['0.5']

def longest_streak(days):
    best = cur = 0; prev = None
    for d in sorted(days):
        cur = cur + 1 if prev is not None and d == prev + 1 else 1
        best = max(best, cur); prev = d
    return best

written = 0
for uid in users_all:
    wid = uid2wid.get(uid)
    if wid is None or pd.isna(wid):
        continue
    wid = int(wid)
    o = dict(v=1, year=2026, asOf=AS_OF, wid=wid, name=uid2name.get(uid) or str(wid))
    ex = EXTRA.get(int(uid), {})
    fl, ft, approx = first_local.get(uid), first_type.get(uid), bool(first_approx.get(uid, False))
    fw = first_work.get(int(uid))
    if fw is not None and isinstance(fl, pd.Timestamp) and not pd.isna(fl) and fw.normalize() < fl.normalize():
        approx = approx or fw.year < fl.year
        fl, ft = fw, 'attribution'
        n_fw += 1
    o['since'] = int(fl.year) if isinstance(fl, pd.Timestamp) and not pd.isna(fl) else None
    if o['since'] and approx:
        o['sinceApprox'] = True  # 首次出现落在旧票集中记账日，真实时间可能更早
    # calendar
    if uid in calc.index.get_level_values(0):
        cs = calc.loc[uid]
        o['cal'] = [[int(d), int(n)] for d, n in cs.items()]
        o['activeDays'] = int(len(cs)); o['streak'] = longest_streak(cs.index.tolist())
        pk = cs.idxmax(); o['peak'] = dict(day=int(pk), n=int(cs.max())); o['beatDays'] = round(beat_days[uid], 4)
    # votes
    g = vg.get(uid)
    if g is not None:
        vt = dict(n=len(g), up=int((g.dir > 0).sum()), down=int((g.dir < 0).sum()), days=int(g.d.nunique()), beat=round(beat_votes[uid], 4))
        if uid in fav_authors: vt['favAuthors'] = fav_authors[uid]
        if uid in twins: vt['twin'] = twins[uid]
        gw = g[g.work]
        if len(gw):
            vt['orig'] = int((gw.kind == 'original').sum()); vt['transl'] = int((gw.kind == 'translation').sum())
            up = gw[gw.dir > 0]
            if len(up) >= 5:
                vt['cats'] = sorted([[lab, int((up.cat == k).sum())] for k, lab in CATS if (up.cat == k).any()], key=lambda c: -c[1]); vt['catsTotal'] = int(len(up))
        gy = g[g.pub_y.notna()]
        if len(gy) >= 10:
            b = gy.pub_y.astype(int).map(bucket).value_counts()
            vt['eras'] = [[k, int(b.get(k, 0))] for k in BUCKETS]
            vt['oldShare'] = float((gy.pub_y < 2026).mean()); vt['siteOldMedian'] = site_old_median
            gyw = gy[gy.work]
            if len(gyw):
                oldest = gyw.sort_values(['pub_y', 'page_id']).iloc[0]
                vt['oldest'] = ref_row(oldest.page_id)
        o['votes'] = vt
    # forum
    g = fg.get(uid)
    if g is not None:
        fo_ = dict(posts=len(g), threads=int(threads_started.get(uid, 0)), firstResp=int(fresp.get(uid, 0)), replies=int(recv.get(uid, 0)), beat=round(beat_posts[uid], 4))
        tc = g.cat.value_counts(); fo_['topCat'] = tc.index[0]; fo_['topCatShare'] = float(tc.iloc[0] / len(g))
        hh = g.ts_local.dt.hour.value_counts(); fo_['peakHour'] = int(hh.idxmax())
        if 'talk' in ex: fo_['talk'] = ex['talk']
        o['forum'] = fo_
    # revisions
    g = rg.get(uid)
    if g is not None:
        o['edits'] = dict(n=len(g), pages=int(g.page_id.nunique()), maint=int(maint.get(uid, 0)), beat=round(beat_edits[uid], 4))
    # author
    g = cg.get(uid)
    if g is not None:
        live = g[~g.is_deleted].sort_values(['rating', 'page_id'], ascending=[False, True])
        au = dict(works=len(g), originals=int(g.original.sum()), translations=int((~g.original).sum()), live=len(live),
                  supporters=int(sup.get(uid, 0)), supNewShare=(float(supnew.get(uid)) if uid in supnew.index else None),
                  citedBy=int(cited.get(uid, 0)))
        au['top'] = [dict(title=t, rating=int(rt), wid=int(w), kind=k) for t, rt, w, k in zip(live.title, live.rating, live.wid, live.kind)][:3]
        # 时间线：最多 10 篇，多于 10 篇时取分数最高的，按发表日期排列
        tl = live.head(10).sort_values('pub_local')
        au['list'] = [dict(title=x.title, rating=int(x.rating), wid=int(x.wid), kind=x.kind, cat=x.cat, d=str(x.pub_local.date()), **({'img': IMG[x.page_id]} if x.page_id in IMG else {}), **{k: y for k, y in credit(x.page_id).items() if k == 'sub'}) for x in tl.itertuples()]
        lo = live[live.original & (live['cat'] != 'other')]
        if len(lo):
            b0 = lo.iloc[0]
            au['best'] = dict(title=b0.title, rating=int(b0.rating), wid=int(b0.wid), cat=b0['cat'], rk=work_rank[int(b0.page_id)], **({'img': IMG[b0.page_id]} if b0.page_id in IMG else {}), **{k: y for k, y in credit(b0.page_id).items() if k == 'sub'})
            au['han'] = int(sum(han.get(int(i), 0) for i in lo.page_id))
        if uid in fans: au['fans'] = fans[uid]
        if uid in walls: au['wall'] = walls[uid]
        o['author'] = au
    o['reencounter'] = int(reenc.get(uid, 0))
    o.update(SHARE.get(int(uid), {}))
    o.update(TIES.get(int(uid), {}))
    if 'oldWorks' in ex: o['oldWorks'] = ex['oldWorks']
    if 'back' in ex: o['back'] = ex['back']
    # newcomer
    if isinstance(fl, pd.Timestamp) and START <= fl < END:
        nc = dict(first=str(fl.date()), type=ft)
        g = fg.get(uid)
        if g is not None: nc['daysToPost'] = int((g.ts_local.min() - fl).days)
        g = cg.get(uid)
        if g is not None: nc['daysToWork'] = int((g.pub_local.min() - fl).days)
        if 'firstVote' in ex: nc['firstVote'] = ex['firstVote']
        o['newcomer'] = nc
    if str(wid) in KW_USER: o['kw'] = KW_USER[str(wid)]
    with open(os.path.join(DEST, 'users', f'{wid}.json'), 'w') as fh:
        json.dump(o, fh, ensure_ascii=False, separators=(',', ':'))
    written += 1

SITE['userCount'] = written
json.dump(SITE, open(os.path.join(DEST, 'site.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(dict(year=2026, asOf=AS_OF, demo=True, userCount=written, generatedAt=pd.Timestamp.now().isoformat()),
          open(os.path.join(DEST, 'meta.json'), 'w'), ensure_ascii=False)
from user_dist import patch as _ud; _ud(DEST)
print('since moved to first work', n_fw)
print('users written', written)
