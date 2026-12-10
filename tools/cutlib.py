"""Shared cutting library: flood-fill alpha preserving enclosed white."""
import numpy as np
from PIL import Image
from scipy import ndimage

def flood_alpha(rgb):
    """rgb: HxWx3 uint8 (crop with white bg margin). Returns RGBA uint8.
    Background = bright region connected to crop border through non-barrier
    paths. Barrier = dark or saturated pixels, dilated 2px to close outline
    gaps. Enclosed white (body interiors) is NOT reached -> stays opaque."""
    a = rgb.astype(np.int16)
    minch = a.min(axis=2); maxch = a.max(axis=2); sat = maxch - minch
    barrier = (minch < 232) | ((sat > 45) & (minch < 248))
    # closing closes outline gaps (JPEG-thinned strokes) up to ~6px before flooding
    barrier_d = ndimage.binary_erosion(ndimage.binary_dilation(barrier, iterations=3), iterations=3)
    barrier_d = ndimage.binary_dilation(barrier_d, iterations=1)
    free = ~barrier_d
    lab, n = ndimage.label(free, structure=np.ones((3, 3)))
    border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border)) if border else np.zeros_like(free)
    interior = ~bg
    core = ndimage.binary_erosion(interior, iterations=2)
    ramp = np.clip((250.0 - minch) * 255.0 / 42.0, 0, 255)
    alpha = np.where(core, 255.0, np.where(interior, np.maximum(ramp, 100.0), 0.0))
    # soft AA just outside interior edge: 1px band of bg adjacent to interior
    band = bg & ndimage.binary_dilation(interior, iterations=1)
    alpha = np.where(band, np.minimum(ramp, 90.0), alpha)
    af = (alpha / 255.0)[..., None]
    safe = np.maximum(af, 1e-3)
    out = np.clip((rgb.astype(np.float32) - (1 - af) * 255.0) / safe, 0, 255)
    out = np.where(af > 0.02, out, 0)
    return np.dstack([out, alpha]).astype(np.uint8)

def strip_ground_line_rgb(crop, fmask_crop):
    """Paint out ground-line ink rows (wide thin band at ink bottom) BEFORE
    flood fill, so the leg gap above the line stays open to the background.
    Returns (crop, bottom_row_of_remaining_ink)."""
    ink = fmask_crop
    ys, xs = np.where(ink)
    if len(ys) == 0: return crop, 0
    y1 = ys.max(); w = xs.max() - xs.min() + 1
    rows = []
    for y in range(y1, max(y1 - 7, -1), -1):
        xsr = np.where(ink[y])[0]
        span = (xsr.max() - xsr.min() + 1) if len(xsr) else 0
        if len(xsr) and span > 0.72 * w and len(xsr) > 0.72 * span:  # continuous line, not two feet
            rows.append(y)
        else:
            break
    out = crop.copy()
    if 0 < len(rows) <= 6:
        out[rows] = 255
        ink2 = ink.copy(); ink2[rows] = False
        ys2 = np.where(ink2)[0]
        return out, int(ys2.max()) if len(ys2) else y1
    return out, int(y1)

def strip_ground_line(rgba):
    return rgba

def cleanup_ground_ticks(rgba):
    """Remove ground-line remnants: in the bottom 3 rows, drop opaque pixels
    outside the feet span measured just above the line rows."""
    a = rgba[..., 3] > 40
    ys, xs = np.where(a)
    if len(ys) == 0: return rgba
    yb = ys.max()
    ref = a[max(yb - 12, 0):max(yb - 3, 1)]
    rxs = np.where(ref.any(axis=0))[0]
    if len(rxs) == 0: return rgba
    lo, hi = rxs.min() - 3, rxs.max() + 3
    out = rgba.copy()
    for y in range(max(yb - 2, 0), yb + 1):
        row = np.where(a[y])[0]
        bad = row[(row < lo) | (row > hi)]
        out[y, bad, 3] = 0
    # line segments between the feet: bottom-row pixels with no opaque
    # support within 3 rows above (feet pixels connect upward to the legs)
    for y in range(max(yb - 1, 0), yb + 1):
        above = a[max(y - 3, 0):y]
        if above.shape[0] == 0: continue
        sup = _ndi_dilate_cols(above.any(axis=0))
        row = np.where(a[y])[0]
        bad = row[~sup[row]]
        out[y, bad, 3] = 0
    return out

def _ndi_dilate_cols(v):
    from scipy import ndimage as _n
    return _n.binary_dilation(v, iterations=2)

def trim(rgba, pad=2):
    a = rgba[..., 3] > 10
    ys, xs = np.where(a)
    y0 = max(ys.min() - pad, 0); y1 = min(ys.max() + pad + 1, rgba.shape[0])
    x0 = max(xs.min() - pad, 0); x1 = min(xs.max() + pad + 1, rgba.shape[1])
    return rgba[y0:y1, x0:x1], (x0, y0)

def cut_sheet(path, n_rows, n_cols, mains_min=1200, flip=False):
    """Returns dict (r,c) -> dict(rgba native crop, feet_x, bottom_off) where
    bottom_off = row_ground - frame_bottom in native px (airborne height)."""
    im = Image.open(path).convert('RGB')
    a = np.array(im).astype(np.int16)
    ink = a.min(axis=2) < 240
    lab, n = ndimage.label(ink, structure=np.ones((3, 3)))
    sizes = ndimage.sum(ink, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    expected = n_rows * n_cols
    order = np.argsort(-sizes)
    mains = sorted([int(i + 1) for i in order[:expected]])
    assert len(mains) == expected and sizes[mains[-1] - 1] > mains_min, (path, len(mains), sizes[order[expected - 1]])
    def ctr(i):
        s = objs[i - 1]
        return ((s[1].start + s[1].stop) / 2, (s[0].start + s[0].stop) / 2)
    by_y = sorted(mains, key=lambda i: ctr(i)[1])
    grid = {}
    for r in range(n_rows):
        grp = sorted(by_y[r * n_cols:(r + 1) * n_cols], key=lambda i: ctr(i)[0])
        for c, m in enumerate(grp): grid[(r, c)] = m
    assign = {m: [m] for m in mains}
    mc = {m: ctr(m) for m in mains}
    for i, s in enumerate(sizes, 1):
        if i in mains or s < 12: continue
        sl = objs[i - 1]; w = sl[1].stop - sl[1].start; h = sl[0].stop - sl[0].start
        if h <= 6 and w > 4 * h: continue  # ground line fragment
        cx, cy = ctr(i)
        best = min(mains, key=lambda m: (mc[m][0] - cx) ** 2 + (mc[m][1] - cy) ** 2)
        assign[best].append(i)
    frames = {}
    for (r, c), m in sorted(grid.items()):
        fmask = np.isin(lab, assign[m])
        ys, xs = np.where(fmask)
        pad = 8
        y0 = max(ys.min() - pad, 0); y1 = min(ys.max() + pad + 1, ink.shape[0])
        x0 = max(xs.min() - pad, 0); x1 = min(xs.max() + pad + 1, ink.shape[1])
        crop = np.array(im)[y0:y1, x0:x1].copy()
        other = ink[y0:y1, x0:x1] & ~fmask[y0:y1, x0:x1]
        crop[other] = 255
        crop, bot = strip_ground_line_rgb(crop, fmask[y0:y1, x0:x1])
        rgba = cleanup_ground_ticks(flood_alpha(crop))
        rgba, (tx, ty) = trim(rgba)
        if flip:
            rgba = rgba[:, ::-1].copy()
        frames[(r, c)] = dict(rgba=rgba, src_bottom=int(y0) + bot)
    # row ground = max src_bottom in row (ground line may extend 1-2px below feet; strip handled per-frame)
    for r in range(n_rows):
        g = max(frames[(r, c)]['src_bottom'] for c in range(n_cols))
        for c in range(n_cols):
            f = frames[(r, c)]
            f['bottom_off'] = int(g - f['src_bottom'])
    return frames

def cut_sheet_rows(path, row_counts, mains_min=1200, flip=False):
    """Like cut_sheet but rows may have different frame counts."""
    im = Image.open(path).convert('RGB')
    a = np.array(im).astype(np.int16)
    ink = a.min(axis=2) < 240
    lab, n = ndimage.label(ink, structure=np.ones((3, 3)))
    sizes = ndimage.sum(ink, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    expected = sum(row_counts)
    order = np.argsort(-sizes)
    mains = sorted([int(i + 1) for i in order[:expected]])
    assert sizes[mains[-1] - 1] > mains_min, (path, sizes[order[expected - 1]])
    def ctr(i):
        s = objs[i - 1]
        return ((s[1].start + s[1].stop) / 2, (s[0].start + s[0].stop) / 2)
    by_y = sorted(mains, key=lambda i: ctr(i)[1])
    grid = {}; idx = 0
    for r, cnt in enumerate(row_counts):
        grp = sorted(by_y[idx:idx + cnt], key=lambda i: ctr(i)[0]); idx += cnt
        for c, m in enumerate(grp): grid[(r, c)] = m
    assign = {m: [m] for m in mains}
    mc = {m: ctr(m) for m in mains}
    for i, s in enumerate(sizes, 1):
        if i in mains or s < 12: continue
        sl = objs[i - 1]; w = sl[1].stop - sl[1].start; h = sl[0].stop - sl[0].start
        if h <= 6 and w > 4 * h: continue
        cx, cy = ctr(i)
        best = min(mains, key=lambda m: (mc[m][0] - cx) ** 2 + (mc[m][1] - cy) ** 2)
        assign[best].append(i)
    frames = {}
    for (r, c), m in sorted(grid.items()):
        fmask = np.isin(lab, assign[m])
        ys, xs = np.where(fmask)
        pad = 8
        y0 = max(ys.min() - pad, 0); y1 = min(ys.max() + pad + 1, ink.shape[0])
        x0 = max(xs.min() - pad, 0); x1 = min(xs.max() + pad + 1, ink.shape[1])
        crop = np.array(im)[y0:y1, x0:x1].copy()
        other = ink[y0:y1, x0:x1] & ~fmask[y0:y1, x0:x1]
        crop[other] = 255
        crop, bot = strip_ground_line_rgb(crop, fmask[y0:y1, x0:x1])
        rgba = cleanup_ground_ticks(flood_alpha(crop))
        rgba, (tx, ty) = trim(rgba)
        if flip: rgba = rgba[:, ::-1].copy()
        frames[(r, c)] = dict(rgba=rgba, src_bottom=int(y0) + bot)
    for r, cnt in enumerate(row_counts):
        g = max(frames[(r, c)]['src_bottom'] for c in range(cnt))
        for c in range(cnt):
            frames[(r, c)]['bottom_off'] = int(g - frames[(r, c)]['src_bottom'])
    return frames

def head_width(rgba):
    """Head diameter via chord scan from the topmost ink blob."""
    a = rgba[..., 3] > 40
    ys, xs = np.where(a)
    y0 = ys.min()
    top_xs = np.where(a[y0])[0]
    cx = int(top_xs.mean())
    best = 0; below = 0
    for y in range(y0, min(y0 + 45, a.shape[0])):
        row = a[y]
        if not row[cx]: break
        x0 = cx
        while x0 > 0 and row[x0 - 1]: x0 -= 1
        x1 = cx
        while x1 < a.shape[1] - 1 and row[x1 + 1]: x1 += 1
        w = 2 * min(cx - x0, x1 - cx) + 1  # symmetric chord: ignores cape merging on one side
        if w > best: best = w; below = 0
        elif best >= 12 and w < 0.45 * best:
            below += 1
            if below >= 3: break
    return best

def head_center_x(rgba):
    a = rgba[..., 3] > 40
    h = a.shape[0]
    for y in range(h):
        xs = np.where(a[y])[0]
        if len(xs) >= 14:
            return float((xs.min() + xs.max()) / 2)
    return rgba.shape[1] / 2

def feet_x(rgba):
    """Anchor x: midpoint of black (boot/outline) pixels in the bottom band
    (matches previous builds' feet-midpoint anchor; blade is light gray and
    excluded)."""
    a = rgba[..., 3] > 40
    rgb = rgba[..., :3].astype(int)
    lum = rgb.min(axis=2); sat = rgb.max(axis=2) - lum
    black = a & (lum < 130) & (sat < 80)
    ys, xs = np.where(a)
    yb = ys.max()
    band = black[max(yb - 10, 0):yb + 1]
    xsb = np.where(band.any(axis=0))[0]
    if len(xsb) >= 4:
        return float((xsb.min() + xsb.max()) / 2)
    band = a[max(yb - 6, 0):yb + 1]
    xsb = np.where(band.any(axis=0))[0]
    if len(xsb) == 0: return rgba.shape[1] / 2
    return float((xsb.min() + xsb.max()) / 2)

def place(rgba, scale, cell_w, cell_h, ax, ay, bottom_off=0):
    """Scale native frame into a cell; feet (bottom - bottom_off) on ay, feet_x on ax."""
    img = Image.fromarray(rgba)
    w = max(1, round(rgba.shape[1] * scale)); h = max(1, round(rgba.shape[0] * scale))
    img = img.resize((w, h), Image.LANCZOS)
    fx = feet_x(rgba) * scale
    cell = Image.new('RGBA', (cell_w, cell_h), (0, 0, 0, 0))
    px = round(ax - fx); py = round(ay - bottom_off * scale - h)
    dx = 0
    if px < 0: dx = -px; px = 0
    if px + w > cell_w: dx = cell_w - (px + w); px += dx
    cell.paste(img, (px, py), img)
    return cell, dx

def blade_tip(cell_rgba, ax, ay):
    """Forward-most opaque pixel (blade tip proxy) + its height above ground."""
    a = np.array(cell_rgba)
    m = a[..., 3] > 60
    ys, xs = np.where(m)
    i = int(xs.argmax())
    return dict(tip=[int(xs[i]), int(ys[i])], fwd=int(xs[i]) - ax, height=int(ay - ys[i]))

def white_hole_check(cell_rgba):
    """Count transparent pixels fully enclosed by opaque silhouette (holes)."""
    a = np.array(cell_rgba)[..., 3] > 40
    filled = ndimage.binary_fill_holes(a)
    return int((filled & ~a).sum())
