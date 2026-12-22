"""给作品挑一张有代表性的配图。输入 export.sh 导出的 images.csv.gz（今年发布作品的每张图：尺寸、全站有多少页面用过、在源代码里的位置）。
排除：图标 / 横幅 / 主题素材（按尺寸、比例、文件名、使用页面数），以及大面积纯色或透明的图（看缩略图像素）。剩下的取正文里最先出现的一张。"""
import hashlib
import os
import re
import pandas as pd
from common import *  # noqa

IMG_ROOT = os.environ.get('A26_PAGE_IMAGES', '/home/andyblocker/scpper-cn/.data/page-images')
AVATAR_ROOT = os.environ.get('A26_AVATARS', '/home/andyblocker/scpper-cn/.data/avatar-agent/avatars')
AVATAR_DEFAULT_MD5 = 'ce72abbb498b79d3866789cb12d7d368'  # Wikidot 的默认头像 ;-)
WALL_MAX = 90
BAD_NAME = re.compile(r'logo|icon|banner|header|footer|backgr|(?:^|[^a-z])bg|avatar|divid|button|theme|component|stamp|seal|badge|label|class-|warning|clearance|cc-by|license|qr-?code|favicon|border|texture|sidebar|arrow|title', re.I)


def _photo_like(path):
    from PIL import Image
    try:
        im = Image.open(path)
        im.thumbnail((96, 96))
        a = im.convert('RGBA')
    except Exception:
        return False
    px = list(a.getdata())
    n = len(px)
    if sum(q[3] < 128 for q in px) / n > .25:
        return False
    cnt = {}
    for r, g, b, _ in px:
        k = (r >> 4, g >> 4, b >> 4)
        cnt[k] = cnt.get(k, 0) + 1
    top = max(cnt.values()) / n
    lum = [.3 * q[0] + .59 * q[1] + .11 * q[2] for q in px]
    m = sum(lum) / n
    sd = (sum((x - m) ** 2 for x in lum) / n) ** .5
    return top < .55 and sd > 16 and len(cnt) >= 24


def pick_images(page_ids, skip=()):
    """返回 {page_id: [asset, 宽, 高]}"""
    d = pd.read_csv(os.path.join(DS, 'images.csv.gz'))
    d = d[d.page_id.isin(set(page_ids)) & ~d.asset.isin(set(skip))]
    d = d[d.mime.isin(['image/png', 'image/jpeg', 'image/webp']) & (d.w >= 320) & (d.h >= 240) & (d.w / d.h).between(.5, 2.4) & (d.freq <= 3)]
    d = d[~d.url.str.replace(r'[?#].*$', '', regex=True).str.extract(r'([^/]*)$')[0].fillna('').str.contains(BAD_NAME)]
    out = {}
    for pid, g in d.sort_values(['page_id', 'pos', 'img']).groupby('page_id'):
        for r in g.head(6).itertuples():
            low = os.path.join(IMG_ROOT, os.path.splitext(str(r.path))[0] + '-low.webp')
            if os.path.exists(low) and _photo_like(low):
                out[int(pid)] = [int(r.asset), int(r.w), int(r.h)]
                break
    return out


def custom_avatars(wids):
    """换过头像的用户编号（本机头像缓存里有、且不是默认图）"""
    out = set()
    for w in {int(x) for x in wids}:
        k = f'{w:08d}'
        try:
            with open(os.path.join(AVATAR_ROOT, k[:2], k[2:4], k[4:6], f'{w}.bin'), 'rb') as fh:
                if hashlib.md5(fh.read()).hexdigest() != AVATAR_DEFAULT_MD5:
                    out.add(w)
        except OSError:
            pass
    return out


def avatar_wall(rows, custom):
    """rows = [(编号, 名字, +1 篇数)]。前三位是 +1 最多的人（≥3 篇才单列），其余换过头像的在前，再按篇数"""
    rows = sorted(rows, key=lambda r: (-r[2], r[0] not in custom, r[0]))
    lead = [r for r in rows[:3] if r[2] >= 3]
    rest = sorted(rows[len(lead):], key=lambda r: (r[0] not in custom, -r[2], r[0]))
    return [[int(w), str(n), int(c)] for w, n, c in (lead + rest)[:WALL_MAX]]
