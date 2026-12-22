"""各类别自己的内容：每月最高分、最长 / 讨论最多 / 修改最多 / 合著最多的作品、GoI 格式按组织、图书馆书架与典籍、
SCP 异常标签、故事开头、艺术作品配图。由 gen_annual2026.py 调用。"""
import collections
import json
import os
import re
import pandas as pd
from common import *  # noqa

HERE_ = os.path.dirname(os.path.abspath(__file__))
# GoI 格式页面用“_组织名”标签标明用的是谁家的格式
GOI_NAME = {'are-we-cool-yet': 'Are We Cool Yet?', 'uiu': 'UIU', 'nobody': 'Nobody', 'ijamea': 'IJAMEA', 'mc&d': 'MC&D', '其他-jp': '其他'}
# 图书馆标签指南里的“中文原创典籍”
BOOKS = ['苍树与血', '恶性裂痕', '旅行者之书', '范式转移', '梦之谏言', '游人志异', '琅嬛福地藏书阁', '灾兽梦语', '欢声笑语', '灰烬残页', '蜂巢之下', '妖精们', '朝颜文学报']
SCP_ATTR = ['精神影响', '活物', '认知危害', '人造物品', '智能', '人形生物', '动物', '记忆影响', '模因', '现象', '现实扭曲', '植物', '逆模因', '强迫性', '不可摧毁',
            '种群', '自主', '反熵', '尸体', '空间影响', '星际', '建筑', '超维度', '时间影响', '宗教', '食物', '传送', '感知影响', '视觉性', '变形']


def site_features(live, work_row, person, who):
    """live：今年发布、没有删除的作品（load_pages 的行）"""
    w = pd.read_csv(os.path.join(DS, 'works_text.csv.gz'), usecols=['page_id', 'txt']).set_index('page_id').txt.fillna('')
    g = live.copy()
    g['han'] = g.page_id.map(w.str.count('[\u4e00-\u9fff]')).fillna(0).astype(int)
    g['na'] = g.creators.map(len)
    g['m'] = g.pub_local.dt.month
    o = g[g.original]
    by_wid = {int(r.wid): r for r in g.itertuples()}
    out = {}

    b = o.sort_values(['rating', 'page_id'], ascending=[False, True]).drop_duplicates('m').sort_values('m')
    out['monthTop'] = [dict(m=int(r.m), **work_row(r)) for r in b.itertuples()]

    feats = {}
    for c, x in o.groupby('cat'):
        d = {}
        for k, col in [('longest', 'han'), ('discussed', 'comment_count'), ('revised', 'rev_count'), ('coauthors', 'na')]:
            r = next(x.sort_values([col, 'rating'], ascending=False).itertuples())
            d[k] = dict(n=int(getattr(r, col)), **work_row(r))
            if k == 'coauthors':
                d[k]['all'] = [person(a) for a in r.creators]
        feats[c] = d
    out['feats'] = feats
    out['lengthByCat'] = {c: float(x[x.han > 0].han.median()) for c, x in o.groupby('cat') if c != 'art'}

    # GoI 格式：按标签归属；没有这类标签或标成“其他”的算其他，一篇挂两个组织时各算一次
    cnt = collections.Counter()
    for s in g[g.cat == 'goi'].tagset:
        t = [x[1:] for x in s if x.startswith('_')]
        for x in t or ['其他']:
            cnt[GOI_NAME.get(x, x)] += 1
    rest = cnt.pop('其他', 0)
    top = [(k, n) for k, n in cnt.most_common() if n >= 4]
    out['goi'] = dict(orgs=len(cnt), top=[[k, n] for k, n in top], rest=rest + sum(cnt.values()) - sum(n for _, n in top))

    # 图书馆：每篇一本书 [月, 汉字数, 典籍序号, 页面, 标题, 作者]；-1 是翻译，-2 是没有归入典籍的原创
    lib = g[g.cat == 'wanderers'].sort_values('pub_local')
    book = lambda r: -1 if not r.original else next((i for i, t in enumerate(BOOKS) if t in r.tagset), -2)
    lib = lib.assign(b=[book(r) for r in lib.itertuples()])
    ser = lib[lib.b >= 0].groupby('b').agg(n=('page_id', 'size'), people=('creators', lambda s: len({c for x in s for c in x}))).sort_values('n', ascending=False)
    order = {int(b_): i for i, b_ in enumerate(ser.index)}
    out['library'] = dict(books=[[BOOKS[int(i)], int(r.n), int(r.people)] for i, r in ser.iterrows()],
                          shelf=[[int(r.m), int(r.han), order.get(int(r.b), int(r.b)), int(r.wid), r.title, who(r.creators)] for r in lib.itertuples()])

    c = collections.Counter(t for s in o[o.cat == 'scp'].tagset for t in s if t in SCP_ATTR)
    out['scpTags'] = [[k, n] for k, n in c.most_common(14)]
    hb = g[(g.cat == 'article') & g.title.str.startswith('基金会半月刊')].sort_values('pub_local')
    hub = collections.Counter(a for cs in hb.creators for a in cs).most_common(3)
    out['magazine'] = dict(title='基金会半月刊', n=len(hb), wid=int(hb.wid.iloc[-1]), authors=[person(a) for a, _ in hub]) if len(hb) else None

    picks = json.load(open(os.path.join(HERE_, 'picks.json'), encoding='utf-8'))
    out['quotes'], out['gallery'] = [], []
    for q in picks['quotes']:
        r = by_wid.get(q['wid'])
        if r is None or q['q'] not in re.sub(r'\s+', '', w.get(r.page_id, '')):
            print('quote dropped', q); continue
        out['quotes'].append(dict(q=q['q'], **work_row(r)))
    for q in picks['gallery']:
        r = by_wid.get(q['wid'])
        if r is None:
            print('image dropped', q); continue
        out['gallery'].append(dict(asset=q['asset'], w=q['w'], h=q['h'], **work_row(r)))
    sz = pd.read_csv(os.path.join(DS, 'images.csv.gz')).drop_duplicates('asset').set_index('asset')
    out['photos'] = []
    for a in picks['photos']:
        r = by_wid.get(a['wid'])
        if r is None or a['asset'] not in sz.index:
            print('photo dropped', a); continue
        out['photos'].append((r.pub_local, dict(asset=a['asset'], w=int(sz.w[a['asset']]), h=int(sz.h[a['asset']]), **work_row(r))))
    out['photos'] = [x for _, x in sorted(out['photos'], key=lambda t: t[0])]
    return out
