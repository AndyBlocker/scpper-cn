"""Shared loaders for the 2026 annual-summary exploration.

All datasets are exported read-only from the production DB into ../ds (see session log).
Dedup rules (verified 2026-12-15):
  * votes: distinct (pageId, voter, UTC-date, direction) across ALL PageVersions of a page
    (raw Vote rows are duplicated per PageVersion; timestamps are day-granular 00:00 UTC,
    a few tz-dup rows at 08:00 UTC collapse onto the same date).
  * revisions: distinct (pageId, revision wikidotId), earliest timestamp.
  * page metadata: current version (validTo IS NULL) preferred, else latest non-deleted version with rating.
Local time = UTC+8 for Revision / ForumPost / Page.firstPublishedAt. Vote dates are UTC dates.
"""
import os
import json
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DS = os.environ.get('A26_DS') or os.path.join(HERE, '..', 'ds')
OUT = os.environ.get('A26_OUT') or os.path.join(HERE, '..', 'out')
os.makedirs(OUT, exist_ok=True)

AS_OF = os.environ.get('A26_AS_OF', '2026-12-14')  # 统计截止日（含当天）
CUTOFF = pd.Timestamp(AS_OF) + pd.Timedelta(days=1)  # 上界（不含）；去年同期用同一月日
END = str(CUTOFF.date())


def until(year):
    """某年同期的上界（不含）：截止日换成那一年，再加一天；12 月 31 日会进到下一年的 1 月 1 日"""
    return pd.Timestamp(AS_OF).replace(year=int(year)) + pd.Timedelta(days=1)


END25 = str(until(2025).date())
Y = 2026
CONTENT = {'scp', '故事', 'goi格式', 'wanderers', '艺术作品', '文章'}
LANG_TAGS = ['int', 'ru', 'ko', 'fr', 'pl', 'es', 'th', 'jp', 'de', 'it', 'ua', 'pt', 'cs', 'vn', 'cy', 'el', 'eo',
             'et', 'he', 'hu', 'id', 'la', 'nd-da', 'nd-fo', 'nd-no', 'nd-sv', 'nl', 'ro', 'sl', 'tr', 'zh']
SPRING_FESTIVAL = {2025: pd.Timestamp('2025-01-29'), 2026: pd.Timestamp('2026-02-17')}


def load_pages():
    p = pd.read_csv(os.path.join(DS, 'pages.csv.gz'))
    for c in ['pub_local', 'deleted_local']:
        p[c] = pd.to_datetime(p[c], format='mixed')
    # 2026-04 初有一批页面的 firstPublishedAt 正好晚了 8 小时（当时那次抓取写错时区），以建页修订的时间为准
    r = load_revs()
    created = p.page_id.map(r[r.type == 'PAGE_CREATED'].groupby('page_id').ts_local.min())
    p.loc[p.pub_local - created == pd.Timedelta(hours=8), 'pub_local'] = created
    p['is_deleted'] = p.is_deleted.map({'t': True, 'f': False})
    p['y'] = p.pub_local.dt.year
    p['tagset'] = p.tags.fillna('').str.split('|').apply(lambda x: frozenset(t for t in x if t))
    p['work'] = p.tagset.apply(lambda s: bool(s & CONTENT)) & (p.category.fillna('') != 'fragment')
    p['original'] = p.tagset.apply(lambda s: '原创' in s)
    p['kind'] = np.where(p.original, 'original', 'translation')

    def branch(s):
        if '原创' in s:
            return 'cn'
        for t in LANG_TAGS:
            if t in s:
                return t
        return 'en'
    p['branch'] = p.tagset.apply(branch)

    def cat(s):
        for t, k in [('scp', 'scp'), ('goi格式', 'goi'), ('wanderers', 'wanderers'), ('艺术作品', 'art'),
                     ('文章', 'article'), ('故事', 'tale')]:
            if t in s:
                return k
        return 'other'
    p['cat'] = p.tagset.apply(cat)
    # attribution parse: "uid:TYPE|uid:TYPE"
    def creators(a):
        if not isinstance(a, str):
            return ()
        pairs = [x.split(':', 1) for x in a.split('|')]
        main = [int(u) for u, t in pairs if t in ('AUTHOR', 'TRANSLATOR', 'REWRITE')]
        if not main:
            main = [int(u) for u, t in pairs if t == 'SUBMITTER']
        return tuple(sorted(set(main)))
    p['creators'] = p['attrs'].apply(creators)
    p['days_alive'] = (p.deleted_local - p.pub_local).dt.total_seconds() / 86400
    p['slug'] = p.url.str.replace(r'^https?://[^/]+/', '', regex=True).str.lower()
    return p


def load_votes():
    v = pd.read_csv(os.path.join(DS, 'votes_all.csv.gz'), dtype={'who': str})
    v['d'] = pd.to_datetime(v.d)
    v['anon'] = v.who.str.startswith('anon:')
    # 同一人对同一页同一方向、相隔不超过 2 天的票只算一次，取较早的日期。
    # 2026-04-04 有一次抓取把更早的票记到了当天，后来的抓取又补了正确日期，两份都在库里（581 票）；
    # 这一天的重复不论间隔多久都去掉。其他日子的重复一整年只有一百多票。另见 gen_annual2026.py 的 APR4_MOVE。
    v = v.sort_values(['page_id', 'who', 'dir', 'd'], kind='stable')
    same = (v.page_id == v.page_id.shift()) & (v.who == v.who.shift()) & (v.dir == v.dir.shift())
    dup = same & (((v.d - v.d.shift()).dt.days <= 2) | (v.d == '2026-04-04'))
    return v[~dup].reset_index(drop=True)


def load_revs():
    r = pd.read_csv(os.path.join(DS, 'revs.csv.gz'))
    r['ts_local'] = pd.to_datetime(r.ts_local, format='mixed')
    # 导出时已取较早的副本；剩下少量只有"晚 8 小时"那一份的，用编号相邻的修订做参照改回来（编号随时间递增）
    r = r.sort_values('rev_id').reset_index(drop=True)
    h = r.ts_local.astype('datetime64[s]').astype('int64') / 3600
    off = h - h.rolling(41, center=True, min_periods=5).median()
    late = off.between(7, 9) & r.ts_local.between('2026-03-01', '2026-04-10')
    r.loc[late, 'ts_local'] -= pd.Timedelta(hours=8)
    return r


def load_forum():
    f = pd.read_csv(os.path.join(DS, 'forum.csv.gz'))
    f['ts_local'] = pd.to_datetime(f.ts_local, format='mixed')
    return f


# 2022 年以前投票的日期不可靠：上游开始追踪前的旧票被集中记到了这些天（单日 5,000–145,000 票）
VOTE_DUMP_DAYS = pd.to_datetime(['2020-05-02', '2021-06-25', '2022-02-09', '2022-05-14', '2022-05-15', '2022-05-17',
                                 '2022-05-18', '2022-05-19', '2022-05-25', '2024-09-04'])


def load_users():
    """首次出现 = 本人第一次投票 / 编辑 / 发帖（users_first.csv.gz，全历史）。

    不用 User.firstActivityAt：它对约 1,300 名只在论坛发过帖的用户为空，
    而且会把署名日期（= 页面创建日）算进去，让后来才被署名的人"提前出现"好几年。
    没有任何本人行为、只有署名的人，退回库里的值。
    first_approx=True 表示首次出现落在旧票集中记账的日子，真实时间可能更早。
    """
    u = pd.read_csv(os.path.join(DS, 'users.csv.gz'))
    for c in ['first_local', 'last_local']:
        u[c] = pd.to_datetime(u[c], format='mixed')
    u = u.rename(columns={'first_local': 'first_local_db', 'first_type': 'first_type_db'})
    fa = pd.read_csv(os.path.join(DS, 'users_first.csv.gz'))
    for c in ['v0', 'r0', 'f0']:
        fa[c] = pd.to_datetime(fa[c], format='mixed')
    t = fa[['v0', 'r0', 'f0']]
    fa['first_local'] = t.min(axis=1)
    fa['first_type'] = t.fillna(pd.Timestamp('2100-01-01')).idxmin(axis=1).map({'v0': 'vote', 'r0': 'revision', 'f0': 'forum_post'})
    u = u.merge(fa[['user_id', 'first_local', 'first_type']], on='user_id', how='left')
    own = u.first_local.notna()
    u.loc[~own, 'first_local'] = u.loc[~own, 'first_local_db']
    u.loc[~own, 'first_type'] = u.loc[~own, 'first_type_db']
    u['first_approx'] = (u.first_type == 'vote') & u.first_local.dt.normalize().isin(VOTE_DUMP_DAYS)
    return u


def boot_ci(x, stat=np.median, n=2000, seed=7, alpha=0.05):
    x = np.asarray(x)
    x = x[~np.isnan(x)]
    if len(x) < 5:
        return [None, None]
    rng = np.random.default_rng(seed)
    bs = [stat(rng.choice(x, len(x), replace=True)) for _ in range(n)]
    return [float(np.quantile(bs, alpha / 2)), float(np.quantile(bs, 1 - alpha / 2))]


def wilson(k, n, z=1.96):
    if n == 0:
        return [None, None]
    ph = k / n
    den = 1 + z * z / n
    c = (ph + z * z / (2 * n)) / den
    h = z * np.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)) / den
    return [float(c - h), float(c + h)]


def save(section, obj):
    path = os.path.join(OUT, 'metrics.json')
    data = {}
    if os.path.exists(path):
        with open(path) as fh:
            data = json.load(fh)
    data[section] = obj
    with open(path, 'w') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1, default=lambda o: o.item() if hasattr(o, 'item') else str(o))
