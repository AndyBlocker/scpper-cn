"""关系与占比类图形的数据：两张桑葚图（投票者 → 页面年份、新用户 → 做过什么 → 活跃天数）、作品里的颜色 / 钟点 / 年份 / 动物、
合著关系图、高分作品的涨分曲线、配图主色。由 gen_annual2026.py 调用。"""
import collections
import colorsys
import itertools
import math
import os
import re
import numpy as np
import pandas as pd
from common import *  # noqa
from images import IMG_ROOT

START = pd.Timestamp('2026-01-01')
DAY = pd.Timedelta(days=1)

# ---------- 桑葚图 ----------
JOIN = [('2020 年及以前', 0, 2020), ('2021–2023', 2021, 2023), ('2024', 2024, 2024), ('2025', 2025, 2025), ('2026', 2026, 2026)]
PUB = [('2015 年及以前', 0, 2015), ('2016–2020', 2016, 2020), ('2021–2024', 2021, 2024), ('2025', 2025, 2025), ('2026', 2026, 2026)]


def _bucket(y, spec):
    out = pd.Series(-1, index=y.index)
    for i, (_, a, b) in enumerate(spec):
        out[y.between(a, b)] = i
    return out


def vote_flow(p, v, u):
    """今年的票：投票者加入的年份 → 页面发布的年份"""
    x = v[(v.d >= START) & (v.d < CUTOFF) & (v.dir != 0) & ~v.anon]
    a = _bucket(x.who.astype(int).map(u.set_index('user_id').first_local).dt.year, JOIN)
    b = _bucket(x.page_id.map(p.set_index('page_id').pub_local).dt.year, PUB)
    m = pd.crosstab(a, b)
    if -1 in m.index or -1 in m.columns:
        print('votes without year', int((a < 0).sum()), int((b < 0).sum()))
    return dict(cols=[[k for k, *_ in JOIN], [k for k, *_ in PUB]],
                links=[[int(i), int(j), int(m.loc[i, j])] for i in m.index if i >= 0 for j in m.columns if j >= 0 and m.loc[i, j]])


def activity(v, f, r, wid2uid, a, b):
    """[a, b) 之间每个人每天的活动，日期统一用 UTC：投票只记到 UTC 日期，发帖和编辑减 8 小时换算"""
    h = pd.Timedelta(hours=8)
    q = [v[(v.d >= a) & (v.d < b) & ~v.anon].assign(uid=lambda d: d.who.astype(int), k='V')[['uid', 'd', 'k']],
         f[(f.ts_local >= a) & (f.ts_local < b)].assign(uid=lambda d: d.author_wid.map(wid2uid), d=lambda d: (d.ts_local - h).dt.normalize(), k='P').dropna(subset=['uid'])[['uid', 'd', 'k']],
         r[(r.ts_local >= a) & (r.ts_local < b) & r.user_id.notna()].assign(uid=lambda d: d.user_id, d=lambda d: (d.ts_local - h).dt.normalize(), k='R')[['uid', 'd', 'k']]]
    q = pd.concat(q); q['uid'] = q.uid.astype(int)
    return q.drop_duplicates()


DID = ['只投票', '投票和发帖', '只发帖', '发表作品', '其他']
DAYS = [('1 天', 1, 1), ('2–6 天', 2, 6), ('7–29 天', 7, 29), ('30 天以上', 30, 999)]


def newcomer_flow(p, v, f, r, u):
    """新用户：首次活动 → 今年做过什么 → 活跃天数；还有加入一周后仍有活动的比例（两年同一算法）"""
    wid2uid = u.dropna(subset=['wid']).assign(wid=lambda d: d.wid.astype(int)).set_index('wid').user_id
    act = activity(v, f, r, wid2uid, START, CUTOFF)
    nu = u[(u.first_local >= START) & (u.first_local < CUTOFF)]
    did = act.groupby('uid').k.apply(set); days = act.groupby('uid').d.nunique()
    wrote = {int(c) for cs in p[p.work & (p.pub_local >= START) & (p.pub_local < CUTOFF)].creators for c in cs}
    c1, c2 = collections.Counter(), collections.Counter()
    for r_ in nu.itertuples():
        s = did.get(r_.user_id, set()); n = int(days.get(r_.user_id, 1))
        a = {'vote': 0, 'forum_post': 1}.get(r_.first_type, 2)
        b = 3 if r_.user_id in wrote else 1 if {'V', 'P'} <= s else 0 if 'V' in s else 2 if 'P' in s else 4
        c1[(a, b)] += 1; c2[(b, next(i for i, (_, lo, hi) in enumerate(DAYS) if lo <= n <= hi))] += 1
    out = dict(cols=[['投票', '发帖', '其他'], DID, [k for k, *_ in DAYS]], links=[[[a, b, n] for (a, b), n in sorted(c.items())] for c in (c1, c2)])
    stay = {}
    for y in (2025, 2026):
        a, b = pd.Timestamp(f'{y}-01-01'), pd.Timestamp(f'{y}-{END_MD}')
        q = act if y == 2026 else activity(v, f, r, wid2uid, a, b)
        g = u[(u.first_local >= a) & (u.first_local < b - 90 * DAY)].user_id
        q = q[q.uid.isin(set(g))][['uid', 'd']].drop_duplicates()
        gap = (q.d - q.uid.map(q.groupby('uid').d.min())).dt.days
        k = q.uid[gap.between(7, 90)].nunique()
        stay[y] = dict(rate=k / len(g), n=len(g), ci=wilson(k, len(g)))
    out['stay'] = [stay[2025], stay[2026]]
    print('newcomer stay', stay)
    return out


def first_works(p):
    """首篇作品（署名的每个人都是第一次发表）与其他作品的 30 天删除率；只看发布满 30 天的"""
    w = p[p.work]
    a = w.explode('creators').dropna(subset=['creators'])
    first = a.sort_values(['pub_local', 'page_id']).drop_duplicates('creators').set_index('creators').page_id
    x = w[(w.pub_local >= START) & (w.pub_local < CUTOFF - 30 * DAY)].copy()
    x['first'] = [bool(cs) and all(first.get(c) == i for c in cs) for i, cs in zip(x.page_id, x.creators)]
    x['gone'] = x.is_deleted & (x.days_alive <= 30)
    g = x.groupby('first').gone.agg(['mean', 'size'])
    print('first works', g.to_dict('index'))
    return dict(rate=float(g['mean'][True]), n=int(g['size'][True]), otherRate=float(g['mean'][False]), otherN=int(g['size'][False]))


# ---------- 作品里写到的东西 ----------
COLOR = [('白', '#FFFFFF', '白色|雪白|洁白|苍白|惨白'), ('红', '#D9362B', '红色|鲜红|血红|猩红|通红|暗红'), ('黑', '#0E0E0E', '黑色|漆黑|乌黑'),
         ('蓝', '#2F6FDE', '蓝色|湛蓝|蔚蓝|深蓝|淡蓝'), ('灰', '#8D8D8D', '灰色|灰白|深灰'), ('黄', '#F7D117', '(?<!金)黄色|昏黄|枯黄|淡黄'), ('绿', '#2FA35B', '绿色|翠绿|碧绿|墨绿'),
         ('金', '#C9992B', '金色|金黄'), ('棕', '#7B4A2B', '棕色|褐色'), ('紫', '#7C4DD6', '紫色|紫红'), ('粉', '#F59CC0', '粉色|粉红'), ('橙', '#F5832A', '橙色|橘色|橘黄|橙黄'), ('银', '#C9CED6', '银色|银白')]
_CN = {'一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '十一': 11, '十二': 12}
_CLOCK = re.compile(r'(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|深夜|半夜|夜里|午夜)(十[一二]|[一二两三四五六七八九十]|\d{1,2})点(?!点|头|儿|子)')
# 先去掉不是在说动物的词，再数写到它的作品
ANIMAL = [('🐱', '猫', '猫头鹰|猫眼|熊猫|猫腻|照猫画虎|豹猫'), ('🐶', '狗|犬类|猎犬|家犬|警犬|牧羊犬', '狗屁|狗屎|走狗|狗日|狗东西|狗腿|热狗|狐朋狗友|天狗|狗血|狗娘养|狗头军师'),
          ('🐦', '鸟|麻雀|鸽子|白鸽|乌鸦|渡鸦', '菜鸟|鸟嘴|鸟居|鸟枪|乌鸦嘴'), ('🐟', '鱼', '摸鱼|鱼肉|鱼贯|打鲨鱼|鲨鱼|鳄鱼|章鱼|鱿鱼|鲸鱼|鱼龙混杂|鱼雷|鱼尾纹|鱼目混珠|漏网之鱼|沉鱼|木鱼|鱼死网破|美人鱼|人鱼'),
          ('🐭', '老鼠|白鼠|小鼠|家鼠|鼠群|鼠类|鼠巢|仓鼠', ''), ('🐰', '兔', '兔崽子|兔女郎|守株待兔|玉兔|兔死'), ('🐍', '蛇', '蛇之手|蛇形|打草惊蛇|牛鬼蛇神|虎头蛇尾|蛇皮袋|画蛇添足|蛇父|蛇头|杯弓蛇影|龙蛇'),
          ('🐺', '狼', '狼狈|狼藉|狼吞虎咽|鬼哭狼嚎|天狼|色狼|狼烟|黄鼠狼|狼牙|狼蛛'), ('🦋', '蝴蝶', '蝴蝶结|蝴蝶效应|蝴蝶鱼'),
          ('🕷️', '蜘蛛', '蜘蛛侠|蜘蛛人'), ('🦊', '狐', '狐疑|狐朋狗友|老狐狸|狐假虎威|火狐|狐步|狐猴|狐臭'), ('🐵', '猴子|猿猴|猕猴|猴群', '毛猴子'), ('🦈', '鲨鱼|大白鲨|鲨群', '打鲨鱼'),
          ('🐳', '鲸', '鲸吞|鲸鲨'), ('🐻', '棕熊|北极熊|黑熊|灰熊|小熊|巨熊|熊类', '小熊维尼|小熊猫'), ('🐑', '羔羊|山羊|羊群|绵羊|羊羔|小羊|牛羊', '替罪羔羊'),
          ('🦌', '鹿', '鹿学院|鹿弹|逐鹿|涿鹿|鹿死谁手|指鹿为马|鹿茸|鹿特丹'), ('🐸', '青蛙|牛蛙|树蛙|蛙鸣', ''), ('🐯', '老虎|猛虎|白虎', '老虎机|老虎钳'), ('🐝', '蜜蜂|黄蜂|马蜂|蜂群', '马蜂窝'), ('🦁', '狮子|雄狮', '狮子头|狮子座|石狮|狮子会')]
ANIMAL_NAME = dict(zip([a for a, *_ in ANIMAL], '猫 狗 鸟 鱼 老鼠 兔子 蛇 狼 蝴蝶 蜘蛛 狐狸 猴子 鲨鱼 鲸 熊 羊 鹿 青蛙 老虎 蜜蜂 狮子'.split()))


def in_works(live, who):
    """今年原创作品的正文里写到的颜色（次数）、钟点、年份、动物（篇数）"""
    t = pd.read_csv(os.path.join(DS, 'works_text.csv.gz'), usecols=['page_id', 'txt'])
    o = live[live.original].set_index('page_id')
    t = t[t.page_id.isin(set(o.index))].assign(txt=lambda d: d.txt.fillna(''))
    colors = []
    for k, hexv, pat in COLOR:
        c = t.txt.str.count(pat); colors.append([k, hexv, int(c.sum()), int((c > 0).sum())])
    colors.sort(key=lambda x: -x[2])

    clock = [dict() for _ in range(24)]
    years = collections.Counter()
    for i, x in zip(t.page_id, t.txt):
        for a, b in _CLOCK.findall(x):
            h = _CN.get(b) or (int(b) if b.isdigit() else 99)
            if h > 24: continue
            if a in ('下午', '傍晚', '晚上') and h < 12: h += 12
            if a in ('深夜', '半夜', '夜里', '午夜') and 8 <= h < 12: h += 12
            if a in ('深夜', '半夜', '夜里', '午夜', '凌晨', '晚上') and h in (12, 24): h = 0
            clock[h % 24].setdefault(i, f'{a}{b}点')
        for y in {int(y) for y in re.findall(r'(?<!\d)(\d{4})\s*年(?!级)', x)}:
            if 1900 <= y < 2050: years[y] += 1
    rows = [[[int(o.wid[i]), o.title[i], who(o.creators[i]), w] for i, w in sorted(c.items(), key=lambda q: (o.pub_local[q[0]], q[0]))] for c in clock]

    zoo = []
    for e, yes, no in ANIMAL:
        x = t.txt.str.replace(no, '', regex=True) if no else t.txt
        zoo.append([e, ANIMAL_NAME[e], int(x.str.contains(yes).sum())])
    zoo.sort(key=lambda x: -x[2])
    print('colors', colors[:4], 'clock', [len(c) for c in rows], 'years', years.most_common(4), 'zoo', [(b, n) for _, b, n in zoo])
    return dict(n=len(t), colors=colors, clock=rows, years=[[y, years[y]] for y in range(1900, 2050) if years[y]], zoo=zoo)


# ---------- 合著 ----------
def coauthors(live, person, work_row):
    """今年的合著原创：每个作者一个点，合写过就连线；同时给出合作人数最多的作者、合著最多的组合（每人只出现一次）"""
    x = live[live.original & (live.creators.map(len) > 1)]
    pair, cnt = collections.Counter(), collections.Counter()
    for cs in x.creators:
        for c in cs: cnt[c] += 1
        for a, b in itertools.combinations(sorted(cs), 2): pair[(a, b)] += 1
    deg = collections.defaultdict(set)
    for a, b in pair: deg[a].add(b); deg[b].add(a)
    ids = sorted(cnt, key=lambda c: (-cnt[c], c)); at = {c: i for i, c in enumerate(ids)}
    edges = [[at[a], at[b], n] for (a, b), n in sorted(pair.items(), key=lambda q: q[1])]
    used, duo = set(), []
    for (a, b), n in sorted(pair.items(), key=lambda q: (-q[1], q[0])):
        if n >= 3 and not {a, b} & used:
            used |= {a, b}; duo.append(dict(n=n, people=[person(a), person(b)]))
    out = dict(works=len(x), share=len(x) / int(live.original.sum()), people=[dict(n=cnt[c], d=len(deg[c]), **person(c)) for c in ids], edges=edges,
               wide=_net(cnt, ids, edges, 900, 800, 9, 3.6), tall=_net(cnt, ids, edges, 380, 640, 5.5, 2),
               most=[dict(n=len(deg[c]), works=cnt[c], **person(c)) for c in sorted(ids, key=lambda c: (-len(deg[c]), -cnt[c], c))[:5]], duo=duo[:5],
               top=[work_row(r) for r in x.sort_values(['rating', 'page_id'], ascending=[False, True]).head(3).itertuples()])
    print('coauthors', len(x), len(ids), len(edges), [(d['n'], [q['name'] for q in d['people']]) for d in out['duo']])
    return out


def _groups(n, edges):
    """连通的作者归为一组，大组在前"""
    adj = collections.defaultdict(set)
    for a, b, _ in edges: adj[a].add(b); adj[b].add(a)
    seen, out = set(), []
    for i in range(n):
        if i in seen: continue
        st, c = [i], []
        while st:
            x = st.pop()
            if x in seen: continue
            seen.add(x); c.append(x); st += adj[x] - seen
        out.append(sorted(c))
    return sorted(out, key=len, reverse=True)


def _force(c, edges, R, k, ax, ay, steps=700):
    """一组内的力导向布局（Fruchterman–Reingold），ax、ay 控制扁平程度"""
    at = {x: i for i, x in enumerate(c)}; n = len(c); r = R[c]
    E = [(at[a], at[b]) for a, b, _ in edges if a in at]
    a, b = np.array([e[0] for e in E]), np.array([e[1] for e in E])
    deg = np.bincount(np.r_[a, b], minlength=n)
    t = np.arange(n) * 2.399963; q = np.c_[np.cos(t), np.sin(t)] * np.sqrt(np.arange(n) + .5)[:, None] * k * .6
    for it in range(steps):
        d = q[:, None] - q[None]; s = np.sqrt((d ** 2).sum(-1)) + 1e-3
        f = np.where(s < 5 * k, k * k / s, 0); np.fill_diagonal(f, 0)
        mv = (f[..., None] * d / s[..., None]).sum(1)
        e = q[b] - q[a]; l = np.sqrt((e ** 2).sum(1)) + 1e-3
        g = (l * l / k / np.sqrt(np.minimum(deg[a], deg[b])) * 1.5)[:, None] * e / l[:, None]
        np.add.at(mv, a, g); np.add.at(mv, b, -g)
        mv -= (q - q.mean(0)) * [ax, ay] * .9
        m = np.sqrt((mv ** 2).sum(1)) + 1e-3; cap = k * .5 * (1 - it / steps) + .3
        q += mv / m[:, None] * np.minimum(m, cap)[:, None]
        if it > steps * .55:  # 头像互不遮挡，留一条缝看连线
            d = q[:, None] - q[None]; s = np.sqrt((d ** 2).sum(-1)) + 1e-3
            o = np.maximum(0, r[:, None] + r[None] + k * .16 - s); np.fill_diagonal(o, 0)
            q += (o[..., None] * d / s[..., None]).sum(1) * .5
    return q - q.mean(0)


def _net(cnt, ids, edges, w, h, r0, r1):
    """坐标：最大的一组在中间，其余小组由大到小填进离中心最近的空位，最后裁掉四周空白"""
    n = len(ids); R = np.array([r0 + r1 * math.sqrt(min(cnt[c], 36)) for c in ids]); k = math.sqrt(w * h / n) * .92
    gs = _groups(n, edges); q = np.zeros((n, 2)); done = []
    for gi, c in enumerate(gs):
        p = _force(c, edges, R, k if gi == 0 else k * .8, h / w if gi == 0 else 1, w / h if gi == 0 else 1, 700 if gi == 0 else 200)
        if done:
            pr = np.array(done); best = None
            for ang in np.arange(0, 2 * math.pi, math.pi / 60):
                u = np.array([math.cos(ang) * w, math.sin(ang) * h]) / 2
                for t in np.arange(.1, 2.2, .02):
                    if best is not None and t >= best[0]: break
                    s = p + u * t; dd = np.sqrt(((s[:, None] - q[pr][None]) ** 2).sum(-1)) - R[c][:, None] - R[pr][None]
                    if dd.min() > k * .34: best = (t, s); break
            p = best[1]
        q[c] = p; done += c
    lo, hi = (q - R[:, None]).min(0) - 3, (q + R[:, None]).max(0) + 3
    q -= lo
    return dict(w=round(float(hi[0] - lo[0])), h=round(float(hi[1] - lo[1])), at=[[round(float(x), 1), round(float(y), 1), round(float(z), 1)] for (x, y), z in zip(q, R)])


# ---------- 涨分曲线、配图主色 ----------
def curves(p, v, live, work_row, top=5, step=3):
    """分数最高的几篇原创今年的分数变化：from 是发布日（1 月 1 日 = 0），s 每 step 天取一次当天结束时的分数，最后一个是截止日"""
    end = (CUTOFF - START).days - 1
    out = []
    for r in live[live.original].sort_values(['rating', 'page_id'], ascending=[False, True]).head(top).itertuples():
        y = v[v.page_id == r.page_id].sort_values(['who', 'd'], kind='stable')
        dl = y.dir - y.groupby('who').dir.shift().fillna(0)
        a = int((r.pub_local.normalize() - START).days)
        s = dl.groupby((y.d - START).dt.days.clip(lower=a)).sum().cumsum().reindex(range(a, end + 1)).ffill().fillna(0)
        out.append({'from': a, 'step': step, 's': [int(x) for x in s.iloc[::step]] + ([int(s.iloc[-1])] if (len(s) - 1) % step else []), **work_row(r)})
    return out


def image_colors(live, picked):
    """每篇作品那张配图的主色，按色相排好：[颜色, 页面, 标题]"""
    from PIL import Image
    path = pd.read_csv(os.path.join(DS, 'images.csv.gz')).drop_duplicates('asset').set_index('asset').path
    rows = []
    for r in live.itertuples():
        if r.page_id not in picked: continue
        f = os.path.join(IMG_ROOT, os.path.splitext(str(path[picked[r.page_id][0]]))[0] + '-low.webp')
        with Image.open(f) as im:
            im.thumbnail((40, 40)); px = np.asarray(im.convert('RGB')).reshape(-1, 3) / 255
        sat = px.max(1) - px.min(1)
        key = (px * 5).astype(int) @ np.array([36, 6, 1])
        w = np.bincount(key, weights=.12 + sat, minlength=300)
        c = px[key == w.argmax()].mean(0)
        hh, l, s = colorsys.rgb_to_hls(*c)
        gray = (c.max() - c.min()) < .11
        rows.append((gray, hh if not gray else 0, l, '%02X%02X%02X' % tuple(int(round(x * 255)) for x in c), int(r.wid), r.title))
    col = sorted([x for x in rows if not x[0]], key=lambda x: x[1]); gr = sorted([x for x in rows if x[0]], key=lambda x: x[2])
    print('image colors', len(col), len(gr))
    return dict(color=[[x[3], x[4], x[5]] for x in col], gray=[[x[3], x[4], x[5]] for x in gr])


def object_class(g):
    """SCP 的项目等级，每篇只算一次：带两种等级标签的按列表里靠前的算"""
    order = [('无效化', '无效化'), ('机密分级', '机密分级'), ('等待分级', '等待分级'), ('thaumiel', 'Thaumiel'), ('apollyon', 'Apollyon'), ('archon', 'Archon'), ('ticonderoga', 'Ticonderoga'),
             ('keter', 'Keter'), ('euclid', 'Euclid'), ('safe', 'Safe')]
    c = collections.Counter(next((lab for t, lab in order if t in s), '其他') for s in g.tagset)
    print('object class', dict(c), 'multi', sum(sum(t in s for t, _ in order) > 1 for s in g.tagset))
    return [[k, n] for k, n in c.most_common()]
