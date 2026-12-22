"""把 Noto Sans SC（可变字体）实例化为 900 字重，只保留年度总结页面会用到的字符，输出 woff2。
字符来源：页面与组件源码里的中文、全站 site.json 里的全部字符串（作品名、人名、版块名……）、ASCII 与常用标点。
用法：python -I make_display_font.py <源字体> <输出 woff2> <site.json> <源码文件...>"""
import json, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

src, out, site_json, *sources = sys.argv[1:]
chars = set(chr(c) for c in range(0x20, 0x7F))
chars |= set('，。、：；！？“”‘’（）《》「」…—–·→↑↓×−')
for p in sources:
    chars |= set(open(p, encoding='utf-8').read())
def walk(v):
    if isinstance(v, str): chars.update(v)
    elif isinstance(v, dict):
        for k, x in v.items(): walk(k); walk(x)
    elif isinstance(v, list):
        for x in v: walk(x)
site = json.load(open(site_json, encoding='utf-8'))
# 只在浮层里出现的作品名用正文字体，不打包（否则字体要大一倍多）；声波只留会标在图上的高峰
site.pop('slots', None); site.pop('slotSubs', None)
site.get('links', {}).pop('nodes', None)
site.get('features', {}).get('library', {}).pop('shelf', None)
if 'sound' in site: site['sound']['works'] = [x for x in site['sound']['works'] if x[1] >= 25]
walk(site)
chars = {c for c in chars if c.isprintable() and c not in '\t\r\n'}
cjk = [c for c in chars if ord(c) >= 0x2E80]
font = TTFont(src)
font = instancer.instantiateVariableFont(font, {'wght': 900})
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['kern', 'liga', 'vert', 'palt', 'halt']; opts.name_IDs = ['*']; opts.notdef_outline = True
sub = subset.Subsetter(opts); sub.populate(text=''.join(sorted(chars))); sub.subset(font)
font.flavor = 'woff2'; font.save(out)
import os
print(f'chars={len(chars)} cjk={len(cjk)} glyphs={len(font.getGlyphOrder())} size={os.path.getsize(out)/1024:.0f}KB')
