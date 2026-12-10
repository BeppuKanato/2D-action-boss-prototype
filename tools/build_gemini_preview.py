#!/usr/bin/env python3
"""Build a preview player atlas from Kanato's Gemini sheets (as-is, effects baked in).

Replaces rows: walk(1), jump(2), guard(4), stance(5), iaido(6), gbreak(9).
Adds row 10: slash (normal attack, Gemini slash sheet).
Keeps rows: idle(0), step(3), hurt(7), down(8) from the current atlas.

Alignment: per-sheet uniform scale so standing height = 118 cell px
(same as current atlas). Horizontal anchor = head center -> x=96.
Vertical anchor = sheet ground line -> y=168, airborne offsets preserved.
"""
import base64, io, json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.expanduser('~/workspace/proactivity/2026-12-10-gemini-preview')
SRC = os.path.expanduser('~/workspace/2d-action-game/assets-src/gemini')
CELL, COLS = 192, 8
AX, AY = 96, 168
TARGET_H = 118.0

SHEETS = {  # name: frame count
    'walk2': 6, 'jump2': 6, 'guard': 4, 'counter': 6, 'slash': 6, 'guardbreak': 6,
}

def head_geom(frame_rgba):
    """Largest white component in upper 60% -> (cx, top, diameter)."""
    a = np.array(frame_rgba)
    white = (a[..., 3] > 60) & (a[..., :3].min(axis=2) > 240)
    h = white.shape[0]
    white[int(h * 0.6):, :] = False
    er = ndimage.binary_erosion(white, iterations=3)
    lab, n = ndimage.label(er, structure=np.ones((3, 3)))
    best = None
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 200:
            continue
        w = xs.max() - xs.min() + 1
        hh = ys.max() - ys.min() + 1
        if not (0.6 <= w / hh <= 1.6):
            continue
        if best is None or len(xs) > best[0]:
            best = (len(xs), xs, ys)
    if best is None:
        return None
    _, xs, ys = best
    return (xs.min() + xs.max()) / 2, int(ys.min()) - 3, (xs.max() - xs.min() + 1) + 6

def load_frames(name, n):
    im = Image.open(f'{SRC}/{name}.png').convert('RGBA')
    w = im.width // n
    frames = []
    for i in range(n):
        f = im.crop((i * w, 0, (i + 1) * w, im.height))
        a = np.array(f)
        ys, xs = np.where(a[..., 3] > 40)
        frames.append(dict(img=f, top=int(ys.min()), bottom=int(ys.max()),
                           left=int(xs.min()), right=int(xs.max()), head=head_geom(f)))
    ground = max(f['bottom'] for f in frames)
    # standing height = tallest frame's (feet - head top); crouched/airborne frames are shorter
    ref_h = max(f['bottom'] - f['head'][1] for f in frames if f['head'])
    scale = TARGET_H / ref_h
    return frames, ground, scale

def place(frame, ground, scale):
    a = np.array(frame['img'])
    # trim to alpha bbox
    ys, xs = np.where(a[..., 3] > 40)
    t, b, l, r = int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())
    crop = frame['img'].crop((l, t, r + 1, b + 1))
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    small = crop.resize((nw, nh), Image.LANCZOS)
    cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    head_cx = frame['head'][0] if frame['head'] else (l + r) / 2
    x = round(AX - (head_cx - l) * scale)
    y = round(AY - (ground - t) * scale)
    cell.alpha_composite(small, (x, y))
    return cell

report = {}
placed = {}
for name, n in SHEETS.items():
    frames, ground, scale = load_frames(name, n)
    placed[name] = [place(f, ground, scale) for f in frames]
    heads = [round(f['head'][2] * scale, 1) if f['head'] else None for f in frames]
    report[name] = dict(ground=ground, scale=round(scale, 4), head_px=heads,
                        bottoms=[f['bottom'] for f in frames])
    print(name, report[name])

# ---- assemble atlas: old rows kept, Gemini rows swapped in ----
old = Image.open(f'{ROOT}/assets/player.png').convert('RGBA')
ROWS_OLD = old.height // CELL
new_rows = ROWS_OLD + 1  # + slash row
atlas = Image.new('RGBA', (CELL * COLS, CELL * new_rows), (0, 0, 0, 0))
atlas.alpha_composite(old, (0, 0))

def set_row(row, cells):
    for c in range(COLS):
        atlas.paste(Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0)), (c * CELL, row * CELL))
    for c, cell in enumerate(cells):
        atlas.paste(cell, (c * CELL, row * CELL))

set_row(1, placed['walk2'])                                  # walk 6
set_row(2, placed['jump2'])                                  # jump 6
set_row(4, placed['guard'])                                  # guard 4
set_row(5, [placed['counter'][0]] * 4)                       # stance = counter f1
set_row(6, placed['counter'][1:6])                           # iaido = counter f2..f6
set_row(9, placed['guardbreak'])                             # gbreak 6
set_row(10, placed['slash'])                                 # slash 6 (new row)

atlas.save(f'{ROOT}/assets/player.png', optimize=True)

# verification strip on dark bg
strip = Image.new('RGB', atlas.size, (22, 26, 40))
strip.paste(atlas, (0, 0), atlas)
strip.save(f'{ROOT}/assets-verify/player-gemini-strip.png')

# regenerate base64 data module
buf = io.BytesIO()
atlas.save(buf, format='PNG', optimize=True)
b64 = base64.b64encode(buf.getvalue()).decode()
with open(f'{ROOT}/assets-data/player.js', 'w') as fh:
    fh.write("// player atlas (base64). Gemini preview build 2026-12-10: walk/jump/guard/\n"
             "// counter(stance+iaido)/slash/gbreak rows from Kanato's Gemini sheets as-is;\n"
             "// idle/step/hurt/down rows kept from previous atlas.\n")
    fh.write(f"export const player = {{ name: 'player', frameWidth: {CELL}, frameHeight: {CELL}, dataURI: 'data:image/png;base64,{b64}' }};\n")

json.dump(report, open(f'{ROOT}/assets-verify/gemini-align-report.json', 'w'), indent=1)
print('atlas', atlas.size)
