"""个人关键词用字不在主展示字体里的部分，按出现次数从高到低切成几个小字体，并生成带 unicode-range 的 css。
浏览器只下载当前页面用得到的那几份。先跑 make_display_font.py。
用法：python -I make_display_font_ext.py <源字体> <主展示字体 woff2> <kw_user.json> <输出目录> [份数]"""
import collections, json, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

src, base, kw, outdir = sys.argv[1:5]
parts = int(sys.argv[5]) if len(sys.argv) > 5 else 5
have = set(TTFont(base).getBestCmap())
use = collections.Counter(ch for u in json.load(open(kw, encoding='utf-8')).values() for o in u.values() for it in o['items'] for ch in set(it[0]))
full = instancer.instantiateVariableFont(TTFont(src), {'wght': 900})
cmap = full.getBestCmap()
need = [ord(c) for c, _ in use.most_common() if ord(c) not in have and ord(c) in cmap]
tmp = os.path.join(outdir, '_black.ttf'); full.save(tmp)
size = -(-len(need) // parts); css = ['/* 由 scripts/annual2026/make_display_font_ext.py 生成，不要手改 */']
for i in range(parts):
    cps = sorted(need[i * size:(i + 1) * size]); name = f'noto-sans-sc-black-ext{i}.woff2'
    font = TTFont(tmp); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'palt', 'halt']; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=cps); s.subset(font); font.flavor = 'woff2'; font.save(os.path.join(outdir, name))
    css.append("@font-face {\n  font-family: 'A26 Display';\n  src: url('./%s') format('woff2');\n  font-weight: 900;\n  font-style: normal;\n  font-display: swap;\n  unicode-range: %s;\n}" % (name, ', '.join(f'U+{c:X}' for c in cps)))
    print(name, len(cps), f'{os.path.getsize(os.path.join(outdir, name)) / 1024:.0f}KB')
os.remove(tmp)
open(os.path.join(outdir, 'display-ext.css'), 'w').write('\n'.join(css) + '\n')
