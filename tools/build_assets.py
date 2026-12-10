#!/usr/bin/env python3
"""Build Phaser atlases from Kanato's source sheets with flood-fill alpha."""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cutlib import cut_sheet, cut_sheet_rows, place, blade_tip, head_width, white_hole_check, flood_alpha, strip_ground_line, trim

ROOT = os.path.expanduser('~/workspace/phaser-rebuild')
U = os.path.expanduser('~/workspace/user/files')
os.makedirs(f'{ROOT}/assets', exist_ok=True)
os.makedirs(f'{ROOT}/assets-verify', exist_ok=True)

meta = {'atlases': {}, 'frames': {}, 'geometry': {}, 'whiteFill': {}}

def strip(cells, name, cols):
    cw, ch = cells[0].size
    rows = (len(cells) + cols - 1) // cols
    img = Image.new('RGB', (cw * cols, ch * rows), (22, 26, 40))
    for i, c in enumerate(cells):
        img.paste(c, ((i % cols) * cw, (i // cols) * ch), c)
    img.save(f'{ROOT}/assets-verify/{name}.png')

def save_atlas(cells, cols, name, cell_w, cell_h, extra):
    rows = (len(cells) + cols - 1) // cols
    atlas = Image.new('RGBA', (cell_w * cols, cell_h * rows), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        atlas.paste(c, ((i % cols) * cell_w, (i // cols) * cell_h))
    atlas.save(f'{ROOT}/assets/{name}.png', optimize=True)
    d = dict(frameWidth=cell_w, frameHeight=cell_h, cols=cols, rows=rows, frameCount=len(cells))
    d.update(extra); meta['atlases'][name] = d
    return atlas

# ---------------- PLAYER ----------------
CELL = 192; P_AX, P_AY = 96, 168
s1 = cut_sheet_rows(f'{U}/3B45281A-0BFA-4D76-A5E6-FD564888992F-photo-3F6359BE-A6B8-4ED9-8373-F356AA79A43C.jpg', [6, 8, 6, 6, 4])
s2 = cut_sheet_rows(f'{U}/33BAA6EF-7D64-4F1F-93B9-8E0096B7EED2-photo-0A786BAB-BD20-441E-B2F3-4D12A742B39C.jpg', [8, 10, 4, 6])  # rows: iaido(ignored), counter(ignored), hurt, down
# New counter art: real transparent PNGs, 448px frames, alpha used as-is.
def slice_png(path, n):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)
    out = {}
    bottoms = []
    for i in range(n):
        f = a[:, i * 448:(i + 1) * 448]
        ys = np.where(f[..., 3] > 40)[0]
        bottoms.append(int(ys.max()))
    g = max(bottoms)
    for i in range(n):
        f = a[:, i * 448:(i + 1) * 448].copy()
        f, _ = trim(f, pad=2)
        out[(0, i)] = dict(rgba=f, bottom_off=int(g - bottoms[i]))
    return out
stance = slice_png('/home/hatch/workspace/2d-action-game/assets-src/iai-ready.png', 4)
iaido = slice_png('/home/hatch/workspace/2d-action-game/assets-src/iai-draw.png', 7)
gb = cut_sheet(f'{U}/096AEF11-F3BE-47AC-9335-88B807C0E2C7-photo-99732E31-B7E6-453F-B7BE-7277E12DCB99.jpg', 2, 4)

# scale: sheet1 standing height -> 118 cell px; other sheets matched by head width
stand_h = s1[(0, 0)]['rgba'].shape[0]
sc1 = 118.0 / stand_h
target_head = head_width(s1[(0, 0)]['rgba']) * sc1
def head_scale(fr):
    hw = head_width(fr['rgba'])
    return target_head / hw if hw else sc1
sc2 = head_scale(s2[(0, 0)])
# Height-matched uniform scale for both new sheets (ready f1 standing 254px -> 118 cell px).
# NOTE: new art proportions differ (head/body ratio): head becomes ~30 cell px vs idle 43.
scS = scI = 118.0 / 254.0
scG = head_scale(gb[(0, 0)])
print('player scales', [round(x, 3) for x in (sc1, sc2, scS, scI, scG)], 'target_head', round(target_head, 1))

P_DISP = 74.0 / 118.0
def pcell(fr, sc):
    return place(fr['rgba'], sc, CELL, CELL, P_AX, P_AY, fr['bottom_off'])[0]

player_rows = [
    ('idle',   [pcell(s1[(0, c)], sc1) for c in range(6)]),
    ('walk',   [pcell(s1[(1, c)], sc1) for c in range(8)]),
    ('jump',   [pcell(s1[(2, c)], sc1) for c in range(6)]),
    ('step',   [pcell(s1[(3, c)], sc1) for c in range(6)]),
    ('guard',  [pcell(s1[(4, c)], sc1) for c in range(4)]),
    ('stance', [pcell(stance[(0, c)], scS) for c in range(4)]),
    ('iaido',  [pcell(iaido[(0, c)], scI) for c in range(7)]),
    ('hurt',   [pcell(s2[(2, c)], sc2) for c in range(4)]),
    ('down',   [pcell(s2[(3, c)], sc2) for c in range(6)]),
    ('gbreak', [pcell(gb[(r, c)], scG) for r in range(2) for c in range(4)]),
]
PCOLS = 8
pcells = []
for ri, (name, cells) in enumerate(player_rows):
    for ci, cell in enumerate(cells):
        meta['frames'][f'player.{name}.{ci}'] = dict(atlas='player', index=ri * PCOLS + ci,
            tip=blade_tip(cell, P_AX, P_AY), holes=white_hole_check(cell), origin=[round(P_AX/CELL,4), round(P_AY/CELL,4)])
    pcells += cells + [Image.new('RGBA', (CELL, CELL))] * (PCOLS - len(cells))
save_atlas(pcells, PCOLS, 'player', CELL, CELL, dict(anchorX=P_AX, anchorY=P_AY, displayScale=round(P_DISP, 4), rows=[n for n, _ in player_rows]))
strip(pcells, 'player-strip', PCOLS)
meta['whiteFill']['player'] = max(v['holes'] for k, v in meta['frames'].items() if k.startswith('player.'))

# ---------------- BOSS (tutorial, red scarf) ----------------
B_AX, B_AY, B_H = 112, 171, 135.0
BCELL_W = 256
B_DISP = 104.0 / B_H
boss_src = cut_sheet(f'{U}/49F91FDE-322C-4A68-8CD0-DE6C8D43DA0C-photo-0B8750D1-9735-4441-A086-C44675F58EB5.jpg', 5, 5, flip=True)
bsc = B_H / boss_src[(0, 0)]['rgba'].shape[0]
BOSS_ROWS = ['idle', 'walk', 'overhead', 'sweep', 'big']
def bcell(fr):
    return place(fr['rgba'], bsc, BCELL_W, CELL, B_AX, B_AY, fr['bottom_off'])[0]
boss_rows = {name: [bcell(boss_src[(r, c)]) for c in range(5)] for r, name in enumerate(BOSS_ROWS)}

# mid-descent composite from overhead f3 (index2): rotate forearm+blade fwd-down
from scipy import ndimage as _ndi
def _head_geom(cell):
    arr = np.array(cell)
    lum = arr[..., :3].astype(int).min(axis=2)
    white = (arr[..., 3] > 60) & (lum > 245)
    er = _ndi.binary_erosion(white, iterations=4)
    lab, n = _ndi.label(er, structure=np.ones((3, 3)))
    best = None
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 150: continue
        w = xs.max() - xs.min() + 1; h = ys.max() - ys.min() + 1
        if not (0.65 <= w / h <= 1.5): continue
        if ys.mean() > 105: continue
        if best is None or len(xs) > best[0]: best = (len(xs), xs, ys)
    _, xs, ys = best
    cx = (xs.min() + xs.max()) / 2; cy = (ys.min() + ys.max()) / 2
    r = ((xs.max() - xs.min() + 1) + (ys.max() - ys.min() + 1)) / 4 + 4
    return cx, cy, r

def _blade_comp(cell):
    arr = np.array(cell)
    lum = arr[..., :3].astype(int).min(axis=2); sat = arr[..., :3].astype(int).max(axis=2) - lum
    bm = (arr[..., 3] > 60) & (lum >= 105) & (lum <= 242) & (sat < 60)
    er = _ndi.binary_erosion(bm, iterations=1)
    lab, n = _ndi.label(er, structure=np.ones((3, 3)))
    sizes = _ndi.sum(er, lab, range(1, n + 1))
    pick = int(np.argmax(sizes)) + 1
    lab2, _ = _ndi.label(bm, structure=np.ones((3, 3)))
    full = int(lab2[lab == pick][0])
    return np.where(lab2 == full)

def make_oh_mid(f3, sweep4):
    """Mid-descent freeze frame: f3 upright body (raised arms+blade removed)
    + sweep-f4 arm grafted horizontal at the shoulder (elbow raised), blade
    rotated 40deg down at the wrist. All anchors measured from the cells."""
    arr = np.array(f3).copy()
    alpha = arr[..., 3] > 40
    red = (arr[..., 0].astype(int) > 110) & (arr[..., 0].astype(int) - arr[..., 1].astype(int) > 45)
    Y, X = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
    hx, hy, hr = _head_geom(f3)
    head_disk = (X - hx) ** 2 + (Y - hy) ** 2 <= (hr + 3) ** 2
    shoulder = (int(hx + hr * 0.55), int(hy + hr * 1.55))
    arms = alpha & (Y < shoulder[1] + 8) & (X > hx - 12) & ~head_disk & ~red
    _bys, _bxs = _blade_comp(f3)
    _bm = np.zeros_like(alpha); _bm[_bys, _bxs] = True
    arms = arms | (_ndi.binary_dilation(_bm, iterations=5) & alpha & (Y < shoulder[1] + 8))
    base = arr.copy(); base[arms] = 0
    keep = base[..., 3] > 40
    body = np.zeros_like(keep)
    for dyv in range(1, 16):
        ab = np.zeros_like(keep); ab[dyv:, :] = keep[:-dyv, :]
        be = np.zeros_like(keep); be[:-dyv, :] = keep[dyv:, :]
        body |= (ab & be)
    rep = arms & body & (Y > shoulder[1] - 4)
    base[rep] = [255, 255, 255, 255]
    edge = rep & _ndi.binary_dilation(base[..., 3] == 0, iterations=2)
    base[edge] = [25, 25, 32, 255]
    sarr = np.array(sweep4)
    salpha = sarr[..., 3] > 40
    shx, shy, shr = _head_geom(sweep4)
    ssh = (int(shx + shr * 0.5), int(shy + shr * 1.5))
    bys, bxs = _blade_comp(sweep4)
    tip_i = int(bxs.argmax())
    stip = (int(bxs[tip_i]), int(bys[tip_i]))
    d2 = (bxs - ssh[0]) ** 2 + (bys - ssh[1]) ** 2
    hand_i = int(d2.argmin())
    shand = (int(bxs[hand_i]), int(bys[hand_i]))
    def seg_mask(p0, p1, rad):
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        L2 = dx * dx + dy * dy
        t = np.clip(((X - p0[0]) * dx + (Y - p0[1]) * dy) / L2, 0, 1)
        return salpha & (np.hypot(X - (p0[0] + t * dx), Y - (p0[1] + t * dy)) <= rad)
    arm_seg = seg_mask(ssh, shand, 12) & (X <= shand[0] + 4)
    blade_seg = seg_mask(shand, stip, 10) & (X >= shand[0] - 4)
    off = (shoulder[0] - ssh[0], shoulder[1] - ssh[1])
    hand2 = (shand[0] + off[0], shand[1] + off[1])
    out = Image.fromarray(base, 'RGBA')
    # drop stray specks left from the removed blade
    _oa = np.array(out)
    _lab, _n = _ndi.label(_oa[..., 3] > 40, structure=np.ones((3, 3)))
    if _n > 1:
        _sizes = _ndi.sum(_oa[..., 3] > 40, _lab, range(1, _n + 1))
        _main = int(np.argmax(_sizes)) + 1
        _oa[(_lab > 0) & (_lab != _main)] = 0
        out = Image.fromarray(_oa, 'RGBA')
    for seg, ang in [(arm_seg, 0), (blade_seg, -40)]:
        patch = np.zeros_like(sarr); patch[seg] = sarr[seg]
        canvas = Image.new('RGBA', patch.shape[1::-1], (0, 0, 0, 0))
        canvas.paste(Image.fromarray(patch, 'RGBA'), off)
        if ang: canvas = canvas.rotate(ang, resample=Image.BICUBIC, center=hand2)
        out.alpha_composite(canvas, (0, 0))
    return out, stip, shand, shoulder

oh_mid, _tip, _hand, _elb = make_oh_mid(boss_rows['overhead'][2], boss_rows['sweep'][3])
print('oh-mid src tip/hand/elbow', _tip, _hand, _elb, 'new tip', blade_tip(oh_mid, B_AX, B_AY))
boss_rows['extra'] = [oh_mid, boss_rows['overhead'][4], boss_rows['idle'][0]]
BCOLS = 6
bcells = []
for ri, name in enumerate(BOSS_ROWS + ['extra']):
    cells = boss_rows[name]
    for ci, cell in enumerate(cells):
        meta['frames'][f'boss.{name}.{ci}'] = dict(atlas='boss', index=ri * BCOLS + ci,
            tip=blade_tip(cell, B_AX, B_AY), holes=white_hole_check(cell), origin=[round(B_AX/BCELL_W,4), round(B_AY/CELL,4)])
    bcells += cells + [Image.new('RGBA', (BCELL_W, CELL))] * (BCOLS - len(cells))
save_atlas(bcells, BCOLS, 'boss', BCELL_W, CELL, dict(anchorX=B_AX, anchorY=B_AY, displayScale=round(B_DISP, 4), rows=BOSS_ROWS + ['extra']))
strip(bcells, 'boss-strip', BCOLS)
meta['whiteFill']['boss'] = max(v['holes'] for k, v in meta['frames'].items() if k.startswith('boss.'))

# ---------------- BOSS1 (teal scarf) ----------------
b1_src = cut_sheet(f'{U}/F811B9A5-B4A6-412E-B010-554246FDD6D3-photo-B734AF58-007C-440E-88A1-1982387AB607.jpg', 9, 5, flip=True)
b1sc = B_H / b1_src[(0, 0)]['rgba'].shape[0]
B1_ROWS = ['idle', 'walk', 'thrust1', 'thrust2', 'combo', 'charged', 'ohsweep', 'overhead', 'sweep']
b1cells = []
for r, name in enumerate(B1_ROWS):
    for c in range(5):
        cell, _dx = place(b1_src[(r, c)]['rgba'], b1sc, BCELL_W, CELL, B_AX, B_AY, b1_src[(r, c)]['bottom_off'])
        meta['frames'][f'boss1.{name}.{c}'] = dict(atlas='boss1', index=r * 5 + c,
            tip=blade_tip(cell, B_AX, B_AY), holes=white_hole_check(cell), origin=[round(B_AX/BCELL_W,4), round(B_AY/CELL,4)])
        b1cells.append(cell)
save_atlas(b1cells, 5, 'boss1', BCELL_W, CELL, dict(anchorX=B_AX, anchorY=B_AY, displayScale=round(B_DISP, 4), rows=B1_ROWS))
strip(b1cells, 'boss1-strip', 5)
meta['whiteFill']['boss1'] = max(v['holes'] for k, v in meta['frames'].items() if k.startswith('boss1.'))
print('boss scales', round(bsc, 3), round(b1sc, 3))
json.dump(meta, open(f'{ROOT}/tools/meta-part1.json', 'w'), indent=1)
print('part1 done')

# ---------------- EFFECTS ----------------
def fx_atlas(path, rows_def, name):
    """Grid-cut an FX sheet by ink-projection gaps; flood alpha; cell 256.
    rows_def: list of (rowname, anchor) anchor='center'|'ground'."""
    im = Image.open(path).convert('RGB')
    a = np.array(im).astype(np.int16)
    ink = a.min(axis=2) < 245
    def bounds(proj, count):
        # ink bands separated by >=6px zero gaps; merge to `count` bands
        bands = []
        i = 0
        while i < len(proj):
            if proj[i]:
                j = i; gap = 0
                while j < len(proj):
                    if proj[j]: gap = 0
                    else:
                        gap += 1
                        if gap >= 6: break
                    j += 1
                bands.append((i, j - gap)); i = j
            else: i += 1
        while len(bands) > count:  # merge narrowest band into its nearest neighbor
            k = min(range(len(bands)), key=lambda k: bands[k][1] - bands[k][0])
            if k == 0: nb = 1
            elif k == len(bands) - 1: nb = k - 1
            else: nb = k - 1 if (bands[k][0] - bands[k - 1][1]) < (bands[k + 1][0] - bands[k][1]) else k + 1
            lo, hi = min(k, nb), max(k, nb)
            bands[lo] = (bands[lo][0], bands[hi][1]); del bands[hi]
        if len(bands) != count:  # fallback: equal division snapped to nearest zero-gap
            pts = []
            for k in range(1, count):
                c0 = len(proj) * k // count
                best = min(range(max(c0 - 60, 1), min(c0 + 60, len(proj) - 1)),
                           key=lambda x: (0 if not proj[x] else 1, abs(x - c0)))
                pts.append(best)
            return [0] + pts + [len(proj)]
        pts = [(bands[k][1] + bands[k + 1][0]) // 2 for k in range(count - 1)]
        return [0] + pts + [len(proj)]
    cb = bounds(ink.any(axis=0), 4)
    rb = bounds(ink.any(axis=1), len(rows_def))
    cells = []
    for r, (rname, anchor) in enumerate(rows_def):
        for c in range(4):
            crop = np.array(im)[rb[r]:rb[r + 1], cb[c]:cb[c + 1]]
            rgba = flood_alpha(crop)
            rgba, _ = trim(rgba, pad=3)
            img = Image.fromarray(rgba)
            k = min(240 / img.size[0], 240 / img.size[1], 1.6)
            img = img.resize((max(1, round(img.size[0] * k)), max(1, round(img.size[1] * k))), Image.LANCZOS)
            cell = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
            if anchor == 'ground':
                cell.paste(img, ((256 - img.size[0]) // 2, 228 - img.size[1]), img)
            else:
                cell.paste(img, ((256 - img.size[0]) // 2, (256 - img.size[1]) // 2), img)
            meta['frames'][f'{name}.{rname}.{c}'] = dict(atlas=name, index=r * 4 + c,
                anchor=[128, 228 if anchor == 'ground' else 128], holes=white_hole_check(cell))
            cells.append(cell)
    save_atlas(cells, 4, name, 256, 256, dict(rows=[r for r, _ in rows_def]))
    strip(cells, f'{name}-strip', 4)
    meta['whiteFill'][name] = max(v['holes'] for k, v in meta['frames'].items() if k.startswith(name + '.'))

fx_atlas(f'{U}/19262F9E-8C23-49FC-A35E-1A42321D1FF7-photo-D31B18AF-42BE-48A9-860D-153BC69F5714.jpg',
         [('spark', 'center'), ('guard', 'center'), ('dust', 'ground'), ('attack', 'center'), ('counter', 'center')], 'effects')
fx_atlas(f'{U}/0D2A2926-8767-497D-B45C-A6DF0FB32FEC-photo-28EF0D6A-B25A-46E6-8F21-878D73517AA1.jpg',
         [('boh', 'center'), ('bsw', 'center'), ('bbig', 'center')], 'boss-fx')
fx_atlas(f'{U}/5809CBE4-44EA-4DB0-9E6E-3E6DBFEB7BD0-photo-8A91BEA6-A12A-42A6-8511-72A709E7FF14.jpg',
         [('b1th', 'center'), ('b1oh', 'center'), ('b1sw', 'center')], 'boss1-fx')

# ---------------- GEOMETRY (display px) ----------------
def blade_points(cell, ax, ay):
    """Blade-tip candidates from the blade component (light-gray pixels)."""
    arr = np.array(cell)
    lum = arr[..., :3].astype(int).min(axis=2); sat = arr[..., :3].astype(int).max(axis=2) - lum
    bm = (arr[..., 3] > 60) & (lum >= 105) & (lum <= 242) & (sat < 60)
    # erode: blade interior (width>=4) survives; 1-2px body AA rings vanish
    er = _ndi.binary_erosion(bm, iterations=1)
    lab, n = _ndi.label(er, structure=np.ones((3, 3)))
    if n == 0: return None
    _a = arr[..., 3] > 60
    _ys0 = np.where(_a)[0]; _hy = _ys0.min()
    _hx = int(np.where(_a[_hy])[0].mean())
    sizes = _ndi.sum(er, lab, range(1, n + 1))
    order = np.argsort(-sizes)
    pick = None
    for _o in order:
        _ys_i, _xs_i = np.where(lab == _o + 1)
        if _xs_i.min() <= _hx <= _xs_i.max() and _ys_i.min() <= _hy + 8 <= _ys_i.max(): continue
        pick = int(_o) + 1; break
    if pick is None or sizes[pick - 1] < 15:
        # fallback for thin blades (player iaido): elongated comp above ground band
        lab3, n3 = _ndi.label(bm, structure=np.ones((3, 3)))
        best = None
        for i in range(1, n3 + 1):
            ys_i, xs_i = np.where(lab3 == i)
            if len(xs_i) < 20: continue
            w = xs_i.max() - xs_i.min() + 1; h = ys_i.max() - ys_i.min() + 1
            elong = max(w, h) / max(1, min(w, h))
            if elong < 3 or ys_i.mean() > ay - 22: continue
            if xs_i.min() <= _hx <= xs_i.max() and ys_i.min() <= _hy + 8 <= ys_i.max(): continue
            sc = elong * (len(xs_i) ** 0.5)
            if best is None or sc > best[0]: best = (sc, i)
        if best is None: return None
        ys, xs = np.where(lab3 == best[1])
        def pt2(i): return [round((int(xs[i]) - ax), 1), round((ay - int(ys[i])), 1)]
        fwd_i = int(xs.argmax()); top_i = int(ys.argmin())
        low = np.where(ys > ay - 34)[0]
        low_i = int(low[xs[low].argmax()]) if len(low) else fwd_i
        return dict(fwdMost=pt2(fwd_i), topMost=pt2(top_i), lowMost=pt2(low_i), tipPx=[int(xs[fwd_i]), int(ys[fwd_i])])
    # expand back to the full blade component overlapping the eroded pick
    lab2, _ = _ndi.label(bm, structure=np.ones((3, 3)))
    full = int(lab2[lab == pick][0])
    ys, xs = np.where(lab2 == full)
    def pt(i): return [round((int(xs[i]) - ax), 1), round((ay - int(ys[i])), 1)]
    fwd_i = int(xs.argmax()); top_i = int(ys.argmin())
    low = np.where(ys > ay - 34)[0]
    low_i = int(low[xs[low].argmax()]) if len(low) else fwd_i
    return dict(fwdMost=pt(fwd_i), topMost=pt(top_i), lowMost=pt(low_i),
                tipPx=[int(xs[fwd_i]), int(ys[fwd_i])])

# attach blade points to frame meta (cell px) and rebuild geometry in display px
_atlas_cells = {}
for _name in ['player', 'boss', 'boss1']:
    _im = Image.open(f'{ROOT}/assets/{_name}.png')
    _a = meta['atlases'][_name]
    _atlas_cells[_name] = (_im, _a['frameWidth'], _a['frameHeight'], _a['cols'])
for _k, _v in meta['frames'].items():
    if _v['atlas'] not in _atlas_cells: continue
    _im, _fw, _fh, _cols = _atlas_cells[_v['atlas']]
    _idx = _v['index']
    _cell = _im.crop(((_idx % _cols) * _fw, (_idx // _cols) * _fh, (_idx % _cols + 1) * _fw, (_idx // _cols + 1) * _fh))
    _ax = P_AX if _v['atlas'] == 'player' else B_AX
    _ay = P_AY if _v['atlas'] == 'player' else B_AY
    _bp = blade_points(_cell, _ax, _ay)
    if _bp: _v['blade'] = _bp

def bdisp(key, scale, which='fwdMost'):
    b = meta['frames'][key].get('blade')
    if not b: return None
    return [round(b[which][0] * scale, 1), round(b[which][1] * scale, 1)]

G = {}
def _sil_tip(key):
    # player blade is white-filled like the body: use forward-most opaque
    # pixel above the ground band (excludes feet)
    _v = meta['frames'][key]
    _im, _fw, _fh, _cols = _atlas_cells['player']
    _idx = _v['index']
    _cell = np.array(_im.crop(((_idx % _cols) * _fw, (_idx // _cols) * _fh, (_idx % _cols + 1) * _fw, (_idx // _cols + 1) * _fh)))
    _m = _cell[..., 3] > 60
    _ys, _xs = np.where(_m & (np.arange(_fh)[:, None] < P_AY - 18))
    _i = int(_xs.argmax())
    return [round((_xs[_i] - P_AX) * P_DISP, 1), round((P_AY - _ys[_i]) * P_DISP, 1)]
ia_tips = [_sil_tip(f'player.iaido.{i}') for i in range(7)]
G['playerSlash'] = dict(tips=ia_tips, maxTipFwd=max(t[0] for t in ia_tips if t))
G['playerSlash']['reach'] = round(G['playerSlash']['maxTipFwd'] + 14, 1)
G['bossOverhead'] = {'impact': bdisp('boss.overhead.3', B_DISP, 'lowMost'), 'pull': bdisp('boss.overhead.4', B_DISP, 'lowMost'),
                     'raise': [bdisp(f'boss.overhead.{i}', B_DISP, 'topMost') for i in range(3)]}
G['bossSweep'] = dict(active=[bdisp(f'boss.sweep.{i}', B_DISP) for i in (2, 3)],
                      windup=[bdisp(f'boss.sweep.{i}', B_DISP) for i in (0, 1)], follow=bdisp('boss.sweep.4', B_DISP))
G['bossBig'] = dict(land=bdisp('boss.big.4', B_DISP, 'lowMost'), descend=bdisp('boss.big.3', B_DISP))
_ohm = bdisp('boss.extra.0', B_DISP)
G['bossOhMid'] = dict(tip=_ohm, fwd=_ohm[0], height=_ohm[1])
G['guardFreezeDist'] = round(_ohm[0] + 28, 1)
G['boss1'] = {row: [bdisp(f'boss1.{row}.{i}', B_DISP) for i in range(5)] for row in B1_ROWS}
th1 = max(G['boss1']['thrust1'][2], G['boss1']['thrust1'][3], key=lambda t: t[0])
G['boss1Thrust1'] = dict(tip=th1, band=[26, round(th1[0] + 7.5, 1)], pocket=26)
th2 = max(G['boss1']['thrust2'][2], G['boss1']['thrust2'][3], key=lambda t: t[0])
G['boss1Thrust2'] = dict(tip=th2, advance=34, bandFromAdvancedOrigin=[26, round(th2[0] + 6, 1)], bandFromStartOrigin=[26, round(th2[0] + 34 + 6, 1)])
G['boss1Overhead'] = dict(impact=bdisp('boss1.overhead.3', B_DISP, 'lowMost'),
                          raiseTip=bdisp('boss1.overhead.2', B_DISP, 'topMost'))
G['boss1Overhead']['reach'] = round(G['boss1Overhead']['impact'][0] + 2, 1)
G['boss1Charged'] = dict(impact=bdisp('boss1.charged.3', B_DISP, 'lowMost'))
G['boss1Charged']['reach'] = round(G['boss1Charged']['impact'][0] + 2, 1)
G['boss1ComboOverhead'] = dict(impact=bdisp('boss1.combo.3', B_DISP, 'lowMost'),
                               raiseTip=bdisp('boss1.combo.1', B_DISP, 'topMost'))
G['boss1ComboOverhead']['reach'] = round(G['boss1ComboOverhead']['impact'][0] + 2, 1)
sw = G['boss1']['sweep'][3]
G['boss1Sweep'] = dict(tip=sw, reach=round(sw[0] + 6, 1), bladeHeight=sw[1])
csw = G['boss1']['ohsweep'][3]
G['boss1ComboSweep'] = dict(tip=csw, reach=round(csw[0] + 6, 1), bladeHeight=csw[1])
meta['geometry'] = G
meta['display'] = dict(playerStanding=74, bossStanding=104, playerScale=round(P_DISP, 4), bossScale=round(B_DISP, 4),
                       playerAnchor=[P_AX, P_AY], bossAnchor=[B_AX, B_AY], boss1Anchor=[B_AX, B_AY])
json.dump(meta, open(f'{ROOT}/src/assets/frames-meta.json', 'w'), indent=1)
print(json.dumps(G, indent=1))
print('whiteFill max holes:', meta['whiteFill'])
print('done')
