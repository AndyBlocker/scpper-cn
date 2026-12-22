"""Year-distinctive n-grams in 2026 originals (doc frequency + author diffusion), log-odds w/ Dirichlet prior."""
import sys
import os
import collections
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(__file__))
from common import *  # noqa

p = load_pages().set_index('page_id')
t = pd.read_csv(os.path.join(DS, 'orig_text.csv.gz'))
t['han'] = t.han.fillna('')
MAXLEN = 40000
df = {'t': collections.Counter(), 'b': collections.Counter()}
auth = collections.defaultdict(set)
ndoc = {'t': 0, 'b': 0}
for pid, y, txt in zip(t.page_id, t.y, t.han):
    grp = 't' if y == 2026 else 'b'
    ndoc[grp] += 1
    grams = set()
    for seg in txt[:MAXLEN].split():
        L = len(seg)
        for n in (2, 3, 4):
            for i in range(L - n + 1):
                grams.add(seg[i:i + n])
    df[grp].update(grams)
    if grp == 't':
        cs = p.creators.get(pid, ())
        for g in grams:
            auth[g].update(cs)

T, B = df['t'], df['b']
nt, nb = ndoc['t'], ndoc['b']
cands = [g for g, c in T.items() if c >= 12 and len(auth[g]) >= 5]
alpha0 = 0.01
rows = []
for g in cands:
    yt, yb = T[g], B.get(g, 0)
    a = alpha0 * (yt + yb + 1)
    # per-document rate log-odds with smoothing
    l_t = np.log((yt + a) / (nt - yt + a))
    l_b = np.log((yb + a) / (nb - yb + a))
    var = 1 / (yt + a) + 1 / (yb + a)
    rows.append((g, yt, yb, len(auth[g]), (l_t - l_b) / np.sqrt(var), yt / nt, yb / nb))
r = pd.DataFrame(rows, columns=['gram', 'df26', 'df_base', 'authors26', 'z', 'rate26', 'rate_base'])
r = r[(r.rate26 > 3 * r.rate_base)].sort_values('z', ascending=False)
# drop grams contained in a better-ranked longer gram (keep the longest informative form)
keep = []
for g in r.gram:
    if any((g in k) or (k in g and len(k) >= len(g)) for k in keep):
        continue
    keep.append(g)
    if len(keep) >= 60:
        break
out = r.set_index('gram').loc[keep].reset_index()
save('buzzwords', dict(n_docs_2026=nt, n_docs_base=nb, base_years='2021-2025', min_df=12, min_authors=5,
                       top=out.round(4).to_dict('records')))
print(nt, nb)
print(out.head(60).to_string())
