#!/usr/bin/env python3
"""Build adventure boss1 atlas + purple fx atlas from Kanato's Gemini halberd sheets.

Sheets (~/workspace/2d-action-game/assets-src/boss1-gemini/): 6 frames each
(thrust1/overhead/sweep/throw/aerial), big = 9 frames. Art faces LEFT;
flipped to the game's right-facing convention.
Cell 320x192, anchor (140,171), standing height 135 cell px, display scale
0.7704 (104px on screen). Every sheet is normalized by its own standing
frame, so big.png (0.64x source size) does not shrink the boss.
Rows: 0 idle / 1 walk(bob, no walk sheet) / 2 thrust / 3 overhead / 4 sweep /
      5 combo(big 9f) / 6 throw / 7 aerial / 8 extra[stagger, down, gearup,
      projectile, charged-hold, -, -, -, -]
FX atlas (boss1-fx): 4 cols x 3 rows, cell 256. Purple streaks/arcs drawn
from measured blade-tip paths, aligned to bossArcFx placement
(center = boss.x + facing*26, GROUND - bladeHeight, scale 0.65).
"""
import base64, io, json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

REPO = os.path.expanduser('~/workspace/github-upload/2d-action-boss-prototype')
SRC = os.path.expanduser('~/workspace/2d-action-game/assets-src/boss1-gemini')
OUTD = os.path.expanduser('~/workspace/boss1-gemini-build')
os.makedirs(OUTD, exist_ok=True)
CW, CH, COLS = 320, 192, 9
AX, AY = 140, 171
TARGET_H = 135.0
DISP = 0.7704

def face_cx(frame):
    a = np.array(frame)
    lum = a[..., :3].astype(int).min(axis=2); sat = a[..., :3].astype(int).max(axis=2) - lum
    helm = (a[..., 3] > 60) & (lum >= 58) & (lum <= 128) & (sat < 38)
    h = helm.shape[0]
    helm[int(h * 0.35):, :] = False
    lab, n = ndimage.label(helm, structure=np.ones((3, 3)))
    best = None
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 60: continue
        w = xs.max() - xs.min() + 1; hh = ys.max() - ys.min() + 1
        if not (1.1 <= w / hh <= 2.6): continue
        if best is None or len(xs) > best[0]: best = (len(xs), xs, ys)
    if best is not None:
        _, xs, ys = best
        return (xs.min() + xs.max()) / 2
    return None

def load(name, n):
    im = Image.open(f'{SRC}/{name}.png').convert('RGBA')
    w = im.width // n
    frames = []
    for i in range(n):
        f = im.crop((i * w, 0, (i + 1) * w, im.height))
        f = f.transpose(Image.FLIP_LEFT_RIGHT)  # source faces left; game convention right
        a = np.array(f)
        ys, xs = np.where(a[..., 3] > 40)
        frames.append(dict(img=f, top=int(ys.min()), bottom=int(ys.max()),
                           left=int(xs.min()), right=int(xs.max()), cx=face_cx(f)))
    ground = max(f['bottom'] for f in frames)
    ref = frames[-1]  # last frame is standing in every sheet
    ref_h = ref['bottom'] - ref['top']
    print(name, 'ref_h', ref_h, 'ground', ground, 'scale', round(TARGET_H / ref_h, 3),
          'cx', [f['cx'] for f in frames])
    return frames, ground, TARGET_H / ref_h

def clean_fragments(img):
    arr = np.array(img)
    al = arr[..., 3] > 40
    lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    if n <= 1: return img
    sizes = [(int((lab == i).sum()), i) for i in range(1, n + 1)]
    main = max(sizes)[1]
    ys, xs = np.where(lab == main)
    keep = arr.copy()
    for size, i in sizes:
        if i == main: continue
        ys2, xs2 = np.where(lab == i)
        # keep detached weapon parts near the body; drop tiny far fragments (cell bleed)
        near = (xs2.min() < xs.max() + 30 and xs2.max() > xs.min() - 30
                and ys2.min() < ys.max() + 20 and ys2.max() > ys.min() - 20)
        if size < 30 or not near:
            keep[lab == i] = 0
    return Image.fromarray(keep, 'RGBA')

def place(frame, ground, scale, dy=0):
    frame = dict(frame, img=clean_fragments(frame['img']))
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
for name, n in [('thrust1', 6), ('overhead', 6), ('sweep', 6), ('throw', 6), ('aerial', 6), ('big', 9)]:
    fr, g, sc = load(name, n)
    sheets[name] = [place(f, g, sc) for f in fr]

# ---- blade measurement (light-gray axe head / spear tip) ----
def blade_comp(cell):
    arr = np.array(cell)
    lum = arr[..., :3].astype(int).min(axis=2); sat = arr[..., :3].astype(int).max(axis=2) - lum
    bm = (arr[..., 3] > 60) & (lum >= 125) & (lum <= 225) & (sat < 50)
    lab, n = ndimage.label(bm, structure=np.ones((3, 3)))
    if n == 0: return None
    best = None
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 15: continue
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

def blade_box(cell):
    bc = blade_comp(cell)
    if bc is None: return None
    ys, xs = bc
    return int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())

def disp(px, py):
    return round((px - AX) * DISP, 1), round((AY - py) * DISP, 1)

M = {}
for name in sheets:
    for i, cell in enumerate(sheets[name]):
        t = tip(cell); bb = blade_box(cell)
        print(name, 'f', i + 1, 'tip', t, 'disp', disp(*t) if t else None,
              'bladeBoxDisp x', (disp(bb[0], bb[2])[0], disp(bb[1], bb[3])[0]) if bb else None,
              'bladeHeights', (disp(bb[0], bb[3])[1], disp(bb[0], bb[2])[1]) if bb else None)
        M[f'{name}.{i}'] = dict(tip=t, box=bb)

# ---- projectile: halberd detached in throw f4 (index 3) ----
def make_projectile(cell):
    arr = np.array(cell)
    al = arr[..., 3] > 40
    lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    # body component = the one containing the head area near anchor top
    comps = []
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 40: continue
        comps.append((len(xs), i, xs, ys))
    comps.sort(reverse=True)
    # weapon = component whose centroid is farthest right (detached, ahead)
    weapon = None
    for size, i, xs, ys in comps:
        if xs.mean() > AX + 20:
            weapon = (i, xs, ys); break
    if weapon is None:
        weapon = (comps[-1][1], comps[-1][2], comps[-1][3])
    i, xs, ys = weapon
    mask = np.zeros(arr.shape[:2], bool); mask[ys, xs] = True
    patch = np.zeros_like(arr); patch[mask] = arr[mask]
    img = Image.fromarray(patch, 'RGBA').crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    cell_out = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    cell_out.alpha_composite(img, (AX - img.width // 2, AY - 60 - img.height // 2))
    print('projectile size', img.size)
    return cell_out

proj = make_projectile(sheets['throw'][3])

th, oh, sw, tw, ae, big = sheets['thrust1'], sheets['overhead'], sheets['sweep'], sheets['throw'], sheets['aerial'], sheets['big']
idle_row = [th[0], th[5], oh[0], oh[5], sw[0], sw[5], tw[0], tw[5], ae[5]]
# walk: no walk sheet; standing frames with a small bob (weak point, noted)
walk_row = []
for i, f in enumerate([oh[5], th[5], oh[5], sw[5]]):
    fr_raw, g_raw, sc_raw = load('overhead', 6) if i % 2 == 0 else load('thrust1', 6)
    walk_row.append(place(fr_raw[5], g_raw, sc_raw, dy=-3 if i % 2 else 0))
walk_row += [idle_row[0]] * 5

rows = [
    idle_row,
    walk_row,
    th + [th[5]] * 3,
    oh + [oh[5]] * 3,
    sw + [sw[5]] * 3,
    big,
    tw + [tw[5]] * 3,
    ae + [ae[5]] * 3,
    [oh[4], ae[3], oh[2], proj, oh[2], th[5], th[5], th[5], th[5]],
]
atlas = Image.new('RGBA', (CW * COLS, CH * len(rows)), (0, 0, 0, 0))
for r, cells in enumerate(rows):
    for c, cell in enumerate(cells):
        atlas.paste(cell, (c * CW, r * CH))
atlas.save(f'{OUTD}/boss1.png', optimize=True)
strip = Image.new('RGB', atlas.size, (22, 26, 40)); strip.paste(atlas, (0, 0), atlas)
strip.resize((strip.width // 3, strip.height // 3)).save(f'{OUTD}/boss1-strip.png')

def holes(cell):
    a = np.array(cell)
    interior = (a[..., 3] <= 40)
    lab, n = ndimage.label(interior, structure=np.ones((3, 3)))
    border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    sizes = [int((lab == i).sum()) for i in range(1, n + 1) if i not in border]
    return max(sizes) if sizes else 0
print('max inner hole px', max(holes(c) for r in rows for c in r))

buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
b64 = base64.b64encode(buf.getvalue()).decode()
js = ("// boss1 atlas (Gemini halberd boss1, tools/build_boss1_gemini.py)\n"
      f"export const boss1 = {{ name: 'boss1', frameWidth: {CW}, frameHeight: {CH}, dataURI: 'data:image/png;base64,{b64}' }};\n")
open(f'{REPO}/assets-data/boss1.js', 'w').write(js)
print('boss1.js bytes', len(js))

mp = f'{REPO}/src/assets/frames-meta.json'
meta = json.load(open(mp))
meta['frames'] = {k: v for k, v in meta['frames'].items() if not k.startswith('boss1.')}
names = ['idle', 'walk', 'thrust', 'overhead', 'sweep', 'combo', 'throw', 'aerial', 'extra']
for r, name in enumerate(names):
    for c, cell in enumerate(rows[r]):
        t = tip(cell)
        meta['frames'][f'boss1.{name}.{c}'] = dict(atlas='boss1', index=r * COLS + c,
            tip=(disp(*t) if t else None), holes=holes(cell), origin=[round(AX / CW, 4), round(AY / CH, 4)])
meta['atlases']['boss1'] = dict(frameWidth=CW, frameHeight=CH, cols=COLS, rows=len(rows),
                                frameCount=COLS * len(rows), anchorX=AX, anchorY=AY,
                                displayScale=DISP, rowNames=names)
json.dump(meta, open(mp, 'w'), indent=1)
print('meta updated')

# ---- purple fx atlas aligned to measured tip paths ----
PURPLE = (168, 85, 247); DPURPLE = (126, 34, 206); WHITE = (255, 255, 255)
FXC = 256
def fx_pt(cell_pt, blade_height):
    px, py = cell_pt
    dx = (px - AX) * DISP; dy = -(AY - py) * DISP
    return (128 + (dx - 26) / 0.65, 128 + (dy + blade_height) / 0.65)

def arc_frames(tips, blade_height):
    frames = []
    pts = [fx_pt(t, blade_height) for t in tips]
    for k in range(4):
        im = Image.new('RGBA', (FXC, FXC), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        upto = max(2, round(len(pts) * (k + 1) / 4)) if k < 3 else len(pts)
        seg = pts[:upto]
        alpha = 255 if k < 3 else 130
        if len(seg) >= 2:
            d.line(seg, fill=DPURPLE + (alpha,), width=11, joint='curve')
            d.line(seg, fill=PURPLE + (alpha,), width=6, joint='curve')
            d.line(seg, fill=WHITE + (alpha,), width=2, joint='curve')
        frames.append(im)
    return frames

def thrust_frames(tip_pt, blade_height):
    frames = []
    tx, ty = fx_pt(tip_pt, blade_height)
    gx = 128 + (10 - 26) / 0.65
    for k in range(4):
        im = Image.new('RGBA', (FXC, FXC), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        ex = gx + (tx - gx) * (0.45 + 0.18 * k)
        alpha = 255 if k < 3 else 130
        d.line([gx, ty, ex, ty], fill=DPURPLE + (alpha,), width=8)
        d.line([gx, ty, ex, ty], fill=PURPLE + (alpha,), width=4)
        d.line([gx, ty, ex, ty], fill=WHITE + (alpha,), width=2)
        frames.append(im)
    return frames

# Manual tip measurements (cell coords, enlarged visual inspection 2026-12-10).
# Auto blade detection confuses shin wraps with the axe head, so tips are hand-measured:
# thrust f4 tip (258,92) axe-rear x228; overhead f5 tip (242,166); sweep f3 tip (235,105)
# blade bottom y125; combo thrust f4 tip (235,110); combo slam f8 tip (245,150).
oh_tips = [(155, 28), (100, 32), (248, 78), (242, 166)]
sw_tips = [(60, 95), (235, 105), (95, 60)]
th_tip = (258, 92)
th_bh = disp(*th_tip)[1]
sw_bh = disp(*sw_tips[1])[1]
print('fx blade heights thrust', th_bh, 'sweep', sw_bh)

def overhead_arc_frames(blade_height):
    # quadratic bezier through measured tips f3 -> f4 -> f5 (stays on the tip path)
    p0, p1, p2 = oh_tips[1], oh_tips[2], oh_tips[3]
    def bez(t):
        return ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0],
                (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1])
    frames = []
    for k in range(4):
        im = Image.new('RGBA', (FXC, FXC), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        t1 = 0.4 + 0.2 * k
        t0 = max(0.0, t1 - 0.45)
        pts = [fx_pt(bez(t0 + (t1 - t0) * i / 16), blade_height) for i in range(17)]
        alpha = 255 if k < 3 else 130
        d.line(pts, fill=DPURPLE + (alpha,), width=11, joint='curve')
        d.line(pts, fill=PURPLE + (alpha,), width=6, joint='curve')
        d.line(pts, fill=WHITE + (alpha,), width=2, joint='curve')
        frames.append(im)
    return frames

def sweep_frames(blade_height):
    frames = []
    x0, y0 = fx_pt(sw_tips[0], blade_height)
    x1, y1 = fx_pt(sw_tips[1], blade_height)
    for k in range(4):
        im = Image.new('RGBA', (FXC, FXC), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        ex = x0 + (x1 - x0) * (0.4 + 0.2 * k)
        alpha = 255 if k < 3 else 130
        d.line([x0, y0, ex, y1], fill=DPURPLE + (alpha,), width=10)
        d.line([x0, y0, ex, y1], fill=PURPLE + (alpha,), width=5)
        d.line([x0, y0, ex, y1], fill=WHITE + (alpha,), width=2)
        frames.append(im)
    return frames

fx_rows = [thrust_frames(th_tip, th_bh), overhead_arc_frames(52), sweep_frames(sw_bh)]
fx_atlas = Image.new('RGBA', (FXC * 4, FXC * 3), (0, 0, 0, 0))
for r, cells in enumerate(fx_rows):
    for c, cell in enumerate(cells):
        fx_atlas.paste(cell, (c * FXC, r * FXC))
fx_atlas.save(f'{OUTD}/boss1-fx.png', optimize=True)
buf = io.BytesIO(); fx_atlas.save(buf, 'PNG', optimize=True)
b64 = base64.b64encode(buf.getvalue()).decode()
js = ("// boss1 fx atlas (purple, measured tip paths, tools/build_boss1_gemini.py)\n"
      f"export const boss1Fx = {{ name: 'boss1-fx', frameWidth: {FXC}, frameHeight: {FXC}, dataURI: 'data:image/png;base64,{b64}' }};\n")
open(f'{REPO}/assets-data/boss1-fx.js', 'w').write(js)
print('boss1-fx.js bytes', len(js))

# composite previews: boss cell + fx overlaid at game placement
def composite(cell, fx_frame, blade_height):
    out = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    out.alpha_composite(cell, (0, 0))
    # fx sprite center at cell coords: AX + 26/DISP, AY - blade_height/DISP; fx cell 256 at scale .65 -> cell px = 256*.65/DISP
    fw = round(256 * 0.65 / DISP)
    fxs = fx_frame.resize((fw, fw), Image.LANCZOS)
    cx = round(AX + 26 / DISP); cy = round(AY - blade_height / DISP)
    out.alpha_composite(fxs, (cx - fw // 2, cy - fw // 2))
    return out

comp = Image.new('RGB', (CW * 4, CH * 3), (30, 34, 48))
for i, (cell, fxr, bh) in enumerate([(oh[3], fx_rows[1][1], 52), (oh[4], fx_rows[1][2], 52),
                                     (sw[2], fx_rows[2][2], sw_bh), (th[3], fx_rows[0][2], th_bh)]):
    c = composite(cell, fxr, bh)
    bg = Image.new('RGB', (CW, CH), (30, 34, 48)); bg.paste(c, (0, 0), c)
    comp.paste(bg, ((i % 4) * CW, (i // 4) * CH))
comp.resize((comp.width // 2, comp.height // 2)).save(f'{OUTD}/fx-composite.png')
json.dump({k: dict(tip=v['tip'], box=v['box']) for k, v in M.items()}, open(f'{OUTD}/measure.json', 'w'), indent=1)
print('done')
