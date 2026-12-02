#!/usr/bin/env python3
"""measure_frames.py — frame metrics for the Twilight Terraces screenshots.

Reads the PNG/JPEG files in a directory (sorted by name) and prints, per
frame, mean luminance, garden share, UI share and warm-highlight share, plus
the mean absolute pairwise difference between every pair of frames.

Definitions (frozen — do not change the thresholds):
- luminance: mean Rec.601 luma, 0-255. Pass range 115-190.
- garden: share of pixels that are soil/bed/terrace (relaxed brown earth
  tones, so a dark scrim or a night wash does not hide the soil) or ripe
  fruit (red/orange crops). Pass >= 26%.
- ui: share of cream panel pixels (the HUD panes, buttons and toast).
  Pass <= 24% on every frame.
- warm: share of bright warm pixels (gold, lantern light, ripe red/orange
  at full brightness). Pass >= 1.2% on at least one frame.
- left band (inventory): share of cream pixels inside the left 26% of the
  frame width. Pass >= 12% on at least 2 frames (the brief requires a
  seed and harvest inventory visible on screen).
- right band (calendar): share of cream pixels inside the right 26% of the
  frame width. Pass >= 12% on at least 2 frames (the brief requires the
  season's calendar on screen).
- pairwise: mean absolute per-channel difference between two frames,
  0-255. Pass >= 25 for every pair.

Usage: python3 measure_frames.py screenshots/
"""
import sys
import os
from PIL import Image
import numpy as np


def load(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(np.int16)


def metrics(a):
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    lum = float((0.299 * r + 0.587 * g + 0.114 * b).mean())
    soil = ((r >= 50) & (r <= 220) & (g >= 35) & (g <= 170)
            & (b >= 15) & (b <= 120) & (r > g) & (g > b)
            & ((r - b) > 20) & ((r - g) > 8))
    fruit = ((r > 170) & ((r - g) > 55) & (g < 190) & (b < 130))
    garden = float((soil | fruit).mean() * 100)
    cream = ((r > 235) & (g > 225) & (b > 190) & (r >= g) & (g >= b)
             & ((r - b) < 70))
    ui = float(cream.mean() * 100)
    warm = float(((r > 200) & ((r - g) > 40) & ((r - b) > 60)).mean() * 100)
    w = a.shape[1]
    left = float(cream[:, :int(w * 0.26)].mean() * 100)
    right = float(cream[:, int(w * 0.74):].mean() * 100)
    return lum, garden, ui, warm, left, right


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else 'screenshots'
    names = sorted(n for n in os.listdir(d)
                   if n.lower().endswith(('.png', '.jpg', '.jpeg'))
                   and not n.startswith('.'))
    if not names:
        print('no images in', d)
        return 1
    rows = []
    imgs = {}
    for n in names:
        path = os.path.join(d, n)
        size = os.path.getsize(path)
        a = load(path)
        h, w = a.shape[0], a.shape[1]
        imgs[n] = a
        lum, garden, ui, warm, left, right = metrics(a)
        rows.append((n, lum, garden, ui, warm, left, right, size, w, h))
    print('frame                      lum  garden    ui  warm  left  right  size  dims')
    for n, lum, garden, ui, warm, left, right, size, w, h in rows:
        print(f'{n:<26} {lum:5.1f} {garden:6.1f}% {ui:5.1f}% {warm:5.1f}% '
              f'{left:5.1f}% {right:5.1f}% {size // 1024:4d} KiB {w}x{h}')
    print()
    print('pairwise mean abs diff (0-255):')
    ok = True
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            diff = float(np.abs(imgs[names[i]] - imgs[names[j]]).mean())
            mark = 'PASS' if diff >= 25 else 'FAIL'
            if diff < 25:
                ok = False
            print(f'  {names[i]} vs {names[j]}: {diff:5.1f}  {mark}')
    print()
    print('rules:')
    left_frames = 0
    right_frames = 0
    for n, lum, garden, ui, warm, left, right, size, w, h in rows:
        checks = []
        checks.append(('garden>=26%', garden >= 26))
        checks.append(('ui<=24%', ui <= 24))
        checks.append(('lum 115-190', 115 <= lum <= 190))
        checks.append(('size<=262144', size <= 262144))
        checks.append(('1280x720', w == 1280 and h == 720))
        if left >= 12:
            left_frames += 1
        if right >= 12:
            right_frames += 1
        bad = [c for c, p in checks if not p]
        print(f'  {n}: ' + ('PASS' if not bad else 'FAIL ' + ', '.join(bad)))
    warm_ok = any(w >= 1.2 for _, _, _, _, w, _, _, _, _, _ in rows)
    print(f'  warm>=1.2% on >=1 frame: {"PASS" if warm_ok else "FAIL"}')
    print(f'  inventory (left band)>=12% on >=2 frames: '
          f'{"PASS" if left_frames >= 2 else "FAIL"} ({left_frames} frames)')
    print(f'  calendar (right band)>=12% on >=2 frames: '
          f'{"PASS" if right_frames >= 2 else "FAIL"} ({right_frames} frames)')
    print(f'  pairwise>=25: {"PASS" if ok else "FAIL"}')
    all_ok = (ok and warm_ok and left_frames >= 2 and right_frames >= 2
              and all(g >= 26 and u <= 24 and 115 <= l <= 190 and s <= 262144
                      and w == 1280 and h == 720
                      for _, l, g, u, _, _, _, s, w, h in rows))
    print('OVERALL: ' + ('PASS' if all_ok else 'FAIL'))
    return 0 if all_ok else 1


if __name__ == '__main__':
    sys.exit(main())
