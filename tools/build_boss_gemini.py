#!/usr/bin/env python3
"""Build tutorial-boss atlas from Kanato's Gemini sheets (as-is).

Atlas layout unchanged: 6 cols x 6 rows, cell 256x192, anchor (112,171),
standing height 135 cell px, display scale 0.7704 (104px tall on screen).
Rows: 0 idle / 1 walk / 2 overhead / 3 kick(=sweep slot) / 4 big / 5 extra
Extra: [oh-mid (blade rotated up from strike), stagger1, stagger2, stuck, -, -]
Art faces right (game convention: flipX when facing left).
"""
import base64, io, json, os
import numpy as np
from PIL import Image
from scipy import ndimage

REPO = os.path.expanduser('~/workspace/github-upload/2d-action-boss-prototype')
SRC = os.path.expanduser('~/workspace/2d-action-game/assets-src/boss-gemini')
OUTD = os.path.expanduser('~/workspace/boss-gemini-build')
os.makedirs(OUTD, exist_ok=True)
CW, CH, COLS = 256, 192, 6
AX, AY = 112, 171
TARGET_H = 135.0
DISP = 0.7704

def face_cx(frame):
    a = np.array(frame)
    # helmet: dark gray-blue component in top 35%
    lum = a[..., :3].astype(int).min(axis=2); sat = a[..., :3].astype(int).max(axis=2) - lum
    helm = (a[..., 3] > 60) & (lum >= 58) & (lum <= 128) & (sat < 38)
    h = helm.shape[0]
    helm[int(h * 0.35):, :] = False
    lab, n = ndimage.label(helm, structure=np.ones((3, 3)))
    best = None
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 200: continue
        w = xs.max() - xs.min() + 1; hh = ys.max() - ys.min() + 1
        if not (1.1 <= w / hh <= 2.6): continue
        if best is None or len(xs) > best[0]: best = (len(xs), xs, ys)
    if best is not None:
        _, xs, ys = best
        return (xs.min() + xs.max()) / 2
    return None

def load(name, n=6):
    im = Image.open(f'{SRC}/{name}.png').convert('RGBA')
    w = im.width // n
    frames = []
    for i in range(n):
        f = im.crop((i * w, 0, (i + 1) * w, im.height))
        f = f.transpose(Image.FLIP_LEFT_RIGHT)  # source art faces left; game convention is right-facing
        a = np.array(f)
        ys, xs = np.where(a[..., 3] > 40)
        frames.append(dict(img=f, top=int(ys.min()), bottom=int(ys.max()),
                           left=int(xs.min()), right=int(xs.max()), cx=face_cx(f)))
    ground = max(f['bottom'] for f in frames)
    ref = frames[5]  # standing frame defines scale
    ref_h = ref['bottom'] - ref['top']
    return frames, ground, TARGET_H / ref_h

def place(frame, ground, scale, dy=0):
    a = np.array(frame['img'])
    ys, xs = np.where(a[..., 3] > 40)
    t, b, l, r = int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())
    crop = frame['img'].crop((l, t, r + 1, b + 1))
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    small = crop.resize((nw, nh), Image.LANCZOS)
    cell = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    cx = frame['cx'] if frame['cx'] is not None else (l + r) / 2
    x = round(AX - (cx - l) * scale)
    y = round(AY - (ground - t) * scale) + dy
    cell.alpha_composite(small, (x, y))
    return cell

sheets = {}
for name in ['walk', 'overhead', 'kick', 'big']:
    fr, g, sc = load(name)
    sheets[name] = [place(f, g, sc) for f in fr]
    print(name, 'scale', round(sc, 4), 'ground', g, 'cx', [f['cx'] for f in fr])

def blade_comp(cell):
    arr = np.array(cell)
    lum = arr[..., :3].astype(int).min(axis=2); sat = arr[..., :3].astype(int).max(axis=2) - lum
    bm = (arr[..., 3] > 60) & (lum >= 125) & (lum <= 225) & (sat < 50)
    lab, n = ndimage.label(bm, structure=np.ones((3, 3)))
    if n == 0: return None
    best = None
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 25: continue
        ext = xs.max() - xs.min()
        if best is None or ext > best[0]: best = (ext, ys, xs)
    if best is None: return None
    return best[1], best[2]

def tip(cell):
    bc = blade_comp(cell)
    if bc is None: return None
    ys, xs = bc
    i = int(xs.argmax())
    return int(xs[i]), int(ys[i])

def disp(px, py):
    return round((px - AX) * DISP, 1), round((AY - py) * DISP, 1)

# ---- measurements ----
oh = sheets['overhead']
for i in range(6):
    t = tip(oh[i]); print('overhead f', i + 1, 'tip cell', t, 'disp', disp(*t) if t else None)
kick = sheets['kick']
def foot_tip(cell):
    a = np.array(cell)
    al = a[..., 3] > 40
    bc = blade_comp(cell)
    blade = np.zeros(al.shape, bool)
    if bc is not None: blade[bc] = True
    body = al & ~ndimage.binary_dilation(blade, iterations=3)
    ys, xs = np.where(body)
    cand = [(x, y) for x, y in zip(xs, ys) if 75 < y < 150]
    x, y = max(cand)
    col = np.where(body[:, x])[0]
    col = col[(col > 60) & (col < 160)]
    return int(x), int(col.min()), int(col.max())
for i in range(6):
    ft = foot_tip(kick[i]); print('kick f', i + 1, 'foot x/top/bottom cell', ft, 'reach disp', round((ft[0] - AX) * DISP, 1), 'footTopH', round((AY - ft[1]) * DISP, 1), 'footBotH', round((AY - ft[2]) * DISP, 1))
big = sheets['big']
for i in range(6):
    t = tip(big[i]); print('big f', i + 1, 'tip cell', t, 'disp', disp(*t) if t else None)

# ---- oh-mid: strike frame with blade rotated up 38deg around hand ----
def make_mid(strike):
    arr = np.array(strike).copy()
    ys, xs = blade_comp(strike)
    # hand = blade point nearest the torso anchor
    d2 = (xs - AX) ** 2 + (ys - 115) ** 2
    i = int(d2.argmin()); hand = (int(xs[i]), int(ys[i]))
    mask = np.zeros(arr.shape[:2], bool); mask[ys, xs] = True
    mask = ndimage.binary_dilation(mask, iterations=1) & (arr[..., 3] > 40)
    patch = np.zeros_like(arr); patch[mask] = arr[mask]
    base = arr.copy(); base[mask] = 0
    out = Image.fromarray(base, 'RGBA')
    rot = Image.fromarray(patch, 'RGBA').rotate(28, resample=Image.BICUBIC, center=hand)
    out.alpha_composite(rot, (0, 0))
    return out, hand

mid, hand = make_mid(oh[2])
print('mid hand', hand, 'tip', tip(mid), 'disp', disp(*tip(mid)))

# ---- stuck: strike with blade rotated down so tip touches ground line ----
def make_stuck(strike):
    arr = np.array(strike).copy()
    ys, xs = blade_comp(strike)
    d2 = (xs - AX) ** 2 + (ys - 115) ** 2
    i = int(d2.argmin()); hand = (int(xs[i]), int(ys[i]))
    j = int(xs.argmax()); tipv = (int(xs[j]) - hand[0], int(ys[j]) - hand[1])
    import math
    L = math.hypot(*tipv)
    cur = math.degrees(math.asin(tipv[1] / L))
    need = math.degrees(math.asin(min((AY - hand[1]) / L, 1.0)))
    ang = -(need - cur)  # PIL: negative = clockwise (tip down)
    mask = np.zeros(arr.shape[:2], bool); mask[ys, xs] = True
    mask = ndimage.binary_dilation(mask, iterations=1) & (arr[..., 3] > 40)
    patch = np.zeros_like(arr); patch[mask] = arr[mask]
    base = arr.copy(); base[mask] = 0
    out = Image.fromarray(base, 'RGBA')
    rot = Image.fromarray(patch, 'RGBA').rotate(ang, resample=Image.BICUBIC, center=hand)
    out.alpha_composite(rot, (0, 0))
    print('stuck rotate', round(ang, 1), 'hand', hand)
    return out

stuck = make_stuck(oh[2])
print('stuck tip', tip(stuck))

rows = [
    [oh[5], sheets['walk'][5], oh[5], sheets['walk'][5], oh[5], oh[5]],          # idle
    sheets['walk'],                                                                # walk
    oh,                                                                            # overhead
    kick,                                                                          # kick (sweep slot)
    big,                                                                           # big
    [mid, big[0], oh[4], stuck, oh[5], oh[5]],                                     # extra
]
atlas = Image.new('RGBA', (CW * COLS, CH * 6), (0, 0, 0, 0))
for r, cells in enumerate(rows):
    for c, cell in enumerate(cells):
        atlas.paste(cell, (c * CW, r * CH))
atlas.save(f'{OUTD}/boss.png', optimize=True)
# verify strip on dark
strip = Image.new('RGB', atlas.size, (22, 26, 40)); strip.paste(atlas, (0, 0), atlas)
strip.resize((strip.width // 2, strip.height // 2)).save(f'{OUTD}/boss-strip.png')

# white-hole check
def holes(cell):
    a = np.array(cell)
    interior = (a[..., 3] <= 40)
    lab, n = ndimage.label(interior, structure=np.ones((3, 3)))
    border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    inner = interior & ~np.isin(lab, list(border)) if border else interior
    # count inner transparent px surrounded by opaque (approx: label sizes not touching border)
    sizes = [int((lab == i).sum()) for i in range(1, n + 1) if i not in border]
    return max(sizes) if sizes else 0
print('max inner hole px', max(holes(c) for r in rows for c in r))

# ---- write assets-data/boss.js ----
buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
b64 = base64.b64encode(buf.getvalue()).decode()
js = ("// boss atlas (Gemini tutorial boss, tools/build_boss_gemini.py)\n"
      f"export const boss = {{ name: 'boss', frameWidth: {CW}, frameHeight: {CH}, dataURI: 'data:image/png;base64,{b64}' }};\n")
open(f'{REPO}/assets-data/boss.js', 'w').write(js)
print('boss.js bytes', len(js))

# ---- update frames-meta.json boss entries ----
mp = f'{REPO}/src/assets/frames-meta.json'
meta = json.load(open(mp))
names = ['idle', 'walk', 'overhead', 'sweep', 'big', 'extra']
for r, name in enumerate(names):
    for c, cell in enumerate(rows[r]):
        t = tip(cell)
        meta['frames'][f'boss.{name}.{c}'] = dict(atlas='boss', index=r * COLS + c,
            tip=(disp(*t) if t else None), holes=holes(cell), origin=[round(AX / CW, 4), round(AY / CH, 4)])
meta['atlases']['boss'] = dict(frameWidth=CW, frameHeight=CH, cols=COLS, rows=6, frameCount=36,
                               anchorX=AX, anchorY=AY, displayScale=DISP, rowNames=names)
json.dump(meta, open(mp, 'w'), indent=1)
print('meta updated')
