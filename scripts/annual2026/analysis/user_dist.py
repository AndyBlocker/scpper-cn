"""从已生成的个人 JSON 汇总全站分布（个人页用来对比），写进 site.json 的 userDist。
用法：python -I user_dist.py <annual2026 数据目录> [更多目录...]；生成器在写完个人文件后也会调用 build()。"""
import glob, json, os, sys
import numpy as np


def build(dest):
    rows = [json.load(open(f)) for f in glob.glob(os.path.join(dest, 'users', '*.json'))]
    def q(vals):
        v = np.array([x for x in vals if x is not None], dtype=float)
        return dict(p50=float(np.percentile(v, 50)), p90=float(np.percentile(v, 90)), n=int(len(v))) if len(v) else None
    return dict(
        activeDays=q([r.get('activeDays') for r in rows]),
        votes=q([r['votes']['n'] for r in rows if 'votes' in r]),
        posts=q([r['forum']['posts'] for r in rows if 'forum' in r]),
        reencounterUsers=int(sum(1 for r in rows if r.get('reencounter', 0) > 0)),
        users=len(rows))


def patch(dest):
    p = os.path.join(dest, 'site.json')
    s = json.load(open(p))
    s['userDist'] = build(dest)
    tmp = p + '.tmp'
    json.dump(s, open(tmp, 'w'), ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, p)
    return s['userDist']


if __name__ == '__main__':
    for d in sys.argv[1:]:
        print(d, patch(d))
