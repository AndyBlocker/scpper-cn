"""开场图用的明细：SCP-CN 编号格、最常见词的原句、代表作、链接关系图、竞赛海报与起止日期、流行词卡片。由 gen_annual2026.py 调用。"""
import collections
import math
import os
import re
import sys
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

CAT_IDX = {c: i for i, c in enumerate(['scp', 'tale', 'goi', 'wanderers', 'art', 'article'])}
# 解析链接时把写坏的 HTML 标签当成了页面名（例如“a”正好是《绝地天通》的地址）
BAD_REF = {'a', '<a', 'collapsible', 'module', 'include', 'hcell', 'div', 'span', 'image', 'size', 'tabview', 'iframe', 'html'}


def slot_grid(p, start, who):
    """每个有作品的编号一行：[编号, 页面, 评分, 今年发布 1 / 往年 0, 作者]"""
    m = p.slug.str.extract(r'^scp-cn-(\d{4})$')[0]
    s = p[m.notna() & ~p.is_deleted].assign(no=m.dropna().astype(int))
    s = s[s.no.between(start, start + 999)].sort_values(['no', 'rating'], ascending=[True, False]).drop_duplicates('no')
    return [[int(r.no), int(r.wid), int(r.rating or 0), int(r.y == 2026), who(r.creators)] for r in s.itertuples()]


def works_txt(live):
    t = pd.read_csv(os.path.join(DS, 'works_text.csv.gz'), usecols=['page_id', 'txt'])
    t = t[t.page_id.isin(set(live.page_id))]
    return {int(i): re.sub(r'\s+', '', x) for i, x in zip(t.page_id, t.txt.fillna(''))}


def kwic(live, txt, word, picks, work_row):
    """开场的原句：人工挑选，逐字核对原文，拆成“词的前面 / 后面”两段。最常见的词换了就不出，需要重新挑"""
    if picks['word'] != word:
        print('kwic: 最常见的词变成', word, '，picks.json 里的原句要重挑'); return None
    rows = {int(r.wid): r for r in live[live.original].itertuples()}
    out = []
    for wid, q in picks['lines']:
        r = rows.get(wid)
        if r is None or q.count(word) != 1 or q not in txt.get(r.page_id, ''):
            print('kwic dropped', wid, q); continue
        a, b = q.split(word)
        out.append(dict(a=a, b=b, **work_row(r)))
    out.sort(key=lambda x: -x['rating'])
    print('kwic', word, len(out))
    return dict(word=word, lines=out)


def reps(live, txt, picks, test, work_row):
    """每个词（或动物）的 2–3 篇代表作：高分原创里人工挑选、看过上下文，按现在的分数排"""
    rows = {int(r.wid): r for r in live[live.original].itertuples()}
    out = []
    for k, wids in picks.items():
        ok = [rows[w] for w in wids if w in rows and re.search(test(k), txt.get(rows[w].page_id, ''))]
        if len(ok) < len(wids):
            print('reps dropped', k, set(wids) - {int(r.wid) for r in ok})
        if ok:
            out.append(dict(k=k, works=[work_row(r) for r in sorted(ok, key=lambda r: -r.rating)]))
    print('reps', [(x['k'], [w['rating'] for w in x['works']]) for x in out])
    return out


def label(slug, title):
    """圆里放得下的短名：编号页用编号，“前缀：“名字””只留名字"""
    if re.fullmatch(r'scp-(cn-)?\d+(-[a-z]+)?', slug):
        return title if title.upper().startswith('SCP') else slug.upper()
    return title.split('：')[-1].strip('“”《》[]') if len(title) > 10 else title


def links(p, live, ref_row, n_hub=16, n_new=5):
    """今年新作链接到他人作品的关系。取被链接最多的作品做中心点，外圈是链接它们的新作；算宽、窄两套坐标"""
    pi = p.set_index('page_id')
    r = pd.read_csv(os.path.join(DS, 'refs_cur.csv.gz'))
    r['t'] = r.target.str.lower().str.replace(r'^/', '', regex=True)
    r = r[~r.t.isin(BAD_REF)]
    r['tpid'] = r.t.map(p[~p.is_deleted].drop_duplicates('slug').set_index('slug').page_id)
    r = r.dropna(subset=['tpid']).astype({'tpid': int})
    r = r[r.src_page_id != r.tpid].drop_duplicates(['src_page_id', 'tpid'])
    hub = pi.tagset.apply(lambda s: '中心' in s or '导航' in s)
    ok = set(p[p.work].page_id) - set(hub[hub].index)
    x = r[r.src_page_id.isin(set(live.page_id)) & r.tpid.isin(ok)]
    x = x[[not (set(pi.creators.get(a, ())) & set(pi.creators.get(b, ()))) for a, b in zip(x.src_page_id, x.tpid)]]
    top = x.tpid.value_counts()
    is_new = top.index.isin(set(live.page_id))
    hubs = list(top.index[:n_hub]) + [i for i in top.index[is_new][:n_new] if i not in set(top.index[:n_hub])]
    e = x[x.tpid.isin(hubs)]
    src = {int(k): sorted(hubs.index(t) for t in g.tpid) for k, g in e.groupby('src_page_id')}
    ids = sorted(src, key=lambda i: (src[i], i))
    n = [int(top[h]) for h in hubs]
    out = dict(edges=len(x), citing=int(x.src_page_id.nunique()),
               hubs=[dict(n=c, new=bool(h in set(live.page_id)), label=label(pi.slug[h], pi.title[h]), **ref_row(h)) for h, c in zip(hubs, n)],
               nodes=[[int(pi.wid[i]), CAT_IDX.get(pi['cat'][i], 0), pi.title[i], src[i]] for i in ids])
    for key, (w, h) in dict(wide=(1200, 640), tall=(390, 640)).items():
        out[key] = layout(n, [src[i] for i in ids], w, h)
    return out


def layout(n, src, w, h):
    """中心点按次数定大小、互相推开；只连一个中心的点绕着它排成圈，连多个的落在它们中间。返回 {w,h,hubs:[x,y,圆半径],nodes:[x,y]}"""
    rng = np.random.default_rng(4)
    k = math.sqrt(w * h / 640 / 1200)  # 画布越小，圆和点越密
    dot = 7.2 * k
    R0 = np.array([(11 + 4.6 * math.sqrt(c)) * k for c in n])
    single = collections.Counter(s[0] for s in src if len(s) == 1)
    # 外圈需要的半径：圈间距 dot*1.5，点间距 dot*1.35
    def rings(i):
        left, r, out = single[i], R0[i] + dot * 1.5, []
        while left > 0:
            c = min(left, int(2 * math.pi * r / (dot * 1.35)))
            out.append((r, c)); left -= c; r += dot * 1.35
        return out
    RG = [rings(i) for i in range(len(n))]
    R = np.array([(g[-1][0] if g else R0[i]) + dot * 1.2 for i, g in enumerate(RG)])
    share = np.zeros((len(n), len(n)))
    for s in src:
        for a in s:
            for b in s:
                if a != b:
                    share[a, b] += 1
    ang = np.arange(len(n)) * 2.399963
    pos = np.c_[w / 2 + np.sqrt(np.arange(len(n))) * w * .13 * np.cos(ang), h / 2 + np.sqrt(np.arange(len(n))) * h * .13 * np.sin(ang)]
    for it in range(900):
        d = pos[:, None] - pos[None]
        dist = np.sqrt((d ** 2).sum(-1)) + 1e-6
        u = d / dist[..., None]
        need = R[:, None] + R[None] + 3 * k
        push = np.where(dist < need, (need - dist) * .5, 0); np.fill_diagonal(push, 0)
        pull = np.where(dist > need, (dist - need) * np.minimum(share, 6) * .0004, 0)
        pos += ((push - pull)[..., None] * u).sum(1)
        pos += (np.array([w / 2, h / 2]) - pos) * np.array([.012 * (h / w) ** 2, .012 * min(1, w / h)]) * (1 if it < 780 else 0)
        pos = np.clip(pos, R[:, None] + 2, np.array([w, h]) - R[:, None] - 2)
    nodes, used = [], collections.Counter()
    for s in src:
        if len(s) == 1:
            i, j = s[0], used[s[0]]; used[s[0]] += 1
            for r, c in RG[i]:
                if j < c:
                    a = 2 * math.pi * j / c + r * .7
                    nodes.append([pos[i, 0] + r * math.cos(a), pos[i, 1] + r * math.sin(a)]); break
                j -= c
        else:
            nodes.append(list(pos[s].mean(0) + rng.normal(0, dot * 1.2, 2)))
    q = np.array(nodes); multi = np.array([len(s) > 1 for s in src])
    for _ in range(260):  # 连多个中心的点互相推开，也别压在圆上
        d = q[:, None] - q[None]; dist = np.sqrt((d ** 2).sum(-1)) + 1e-6
        f = np.where(dist < dot * 1.35, (dot * 1.35 - dist) * .4, 0); np.fill_diagonal(f, 0)
        mv = (f[..., None] * d / dist[..., None]).sum(1)
        d2 = q[:, None] - pos[None]; dd = np.sqrt((d2 ** 2).sum(-1)) + 1e-6
        g = np.where(dd < R0 + dot * 1.1, (R0 + dot * 1.1 - dd), 0)
        mv += (g[..., None] * d2 / dd[..., None]).sum(1)
        q[multi] = np.clip(q[multi] + mv[multi], [dot, dot], [w - dot, h - dot])
    # 裁掉四周空白
    lo = np.minimum((pos - R0[:, None]).min(0), q.min(0) - dot) - 4 * k; hi = np.maximum((pos + R0[:, None]).max(0), q.max(0) + dot) + 4 * k
    pos, q, w, h = pos - lo, q - lo, float(hi[0] - lo[0]), float(hi[1] - lo[1])
    return dict(w=round(w), h=round(h), dot=round(dot, 1), hubs=[[round(float(a), 1), round(float(b), 1), round(float(r), 1)] for (a, b), r in zip(pos, R0)],
                nodes=[[round(float(a), 1), round(float(b), 1)] for a, b in q])


def trending(p, live, picks, work_row, work_row_of):
    """流行词：今年原创里用过的篇数、作者数，和 2021–2025 年原创比的倍数。词是人工挑的，数字在这里算"""
    sz = pd.read_csv(os.path.join(DS, 'images.csv.gz')).drop_duplicates('asset').set_index('asset')
    w = pd.read_csv(os.path.join(DS, 'works_text.csv.gz'), usecols=['page_id', 'txt', 'y', 'orig'])
    w = w[w.orig == 1].assign(txt=lambda d: d.txt.fillna(''))
    pi = p.set_index('page_id')
    T = w[(w.y == 2026) & w.page_id.isin(set(live[live.original].page_id))]; B = w[w.y < 2026]
    txt = T.set_index('page_id').txt
    wid2pid = dict(zip(pi.wid.astype(int), pi.index))

    def stat(k):
        c = T.txt.str.count(re.escape(k)); h = T.page_id[c > 0]; old = int(B.txt.str.contains(k, regex=False).sum())
        return dict(word=k, docs=int(len(h)), old=old, authors=len({a for i in h for a in pi.creators[i]}),
                    ratio=round((len(h) / len(T)) / (old / len(B)), 1) if old else None), c

    def img(x):
        pid = wid2pid.get(x['wid'])
        if x['asset'] not in sz.index or work_row_of(pid) is None:
            print('word image dropped', x); return None
        a = sz.loc[x['asset']]
        return dict(asset=x['asset'], w=int(a.w), h=int(a.h), work=work_row_of(pid))

    cv = picks['cover']; s, c = stat(cv['word'])
    top = T.assign(c=c, rating=T.page_id.map(pi.rating)).sort_values(['c', 'rating'], ascending=False).head(5)
    out = dict(cover=dict(**s, img=img(cv), strip=[i for i in map(img, cv['strip']) if i], top=[dict(n=int(r.c), **work_row_of(r.page_id)) for r in top.itertuples()]))
    out['cards'] = [dict(**stat(x['word'])[0], note=x['note'], img=img(x)) for x in picks['cards']]
    out['places'] = [stat(k)[0] for k in picks['places']]
    out['slang'] = []
    for x in picks['slang']:
        pid = wid2pid.get(x['wid']); a = stat(x['word'])[0]
        good = pid in txt.index and re.sub(r'\s+', '', x['q']) in re.sub(r'\s+', '', txt[pid])
        if not good: print('slang quote dropped', x)
        out['slang'].append(dict(**a, **(dict(q=x['q'], work=work_row_of(pid)) if good else {})))
    out['phrases'] = [stat(k)[0] for k in picks['phrases']]
    for k in ('cards', 'places', 'slang', 'phrases'):
        out[k].sort(key=lambda t: -(t['ratio'] or 1e9))
    return out
