#!/usr/bin/env python3
"""Normalize raw generated sprites into 8-bit game sprites.

Pipeline per sprite: edge flood-fill background removal (protects white kit),
despill green fringes, trim, scale by a per-character factor taken from that
character's win pose (so a tucked jump reads as tucked), quantise to 16 colours,
centre in a fixed frame with feet-aligned anchor.

Outputs to ../assets/sprites/. Stadium backdrop is scaled/quantised only.
"""
from __future__ import annotations

import sys
from collections import deque
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
RAW = HERE.parent / 'assets' / 'raw'
# Output goes straight to public/ so `vite build` ships it to dist/hurdles/assets/
# (same mechanism as half-term-fighter's public/half-term-fighter/assets).
OUT = HERE.parent.parent / 'public' / 'hurdles' / 'assets' / 'sprites'

BG_TOL = 48          # flood-fill tolerance from edge colour
CHAR_TARGET_H = 72   # bbox height of the WIN pose per character
FRAME_W, FRAME_H = 96, 96
FEET_Y = 92          # bbox bottom sits here in the frame
HURDLE_TARGET_H = 44
HURDLE_FRAME_W, HURDLE_FRAME_H = 64, 56
BG_W, BG_H = 640, 360


def is_green_key(px) -> bool:
    r, g, b, a = px
    return a > 0 and g > 110 and g > r * 1.25 and g > b * 1.25


def flood_bg(im: Image.Image) -> Image.Image:
    """Remove the background reachable from the image edges."""
    px = im.load()
    w, h = im.size
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    ref = max(corners, key=lambda c: sum(c[:3]))

    def near(c):
        return abs(c[0] - ref[0]) + abs(c[1] - ref[1]) + abs(c[2] - ref[2]) < BG_TOL * 2

    seen = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            q.append((x, y))
    while q:
        x, y = q.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y][x]:
            continue
        seen[y][x] = True
        c = px[x, y]
        if c[3] < 20 or is_green_key(c) or near(c):
            px[x, y] = (0, 0, 0, 0)
            q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    # global chroma sweep + despill for stray keyed pixels inside the silhouette
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and is_green_key(px[x, y]):
                px[x, y] = (0, 0, 0, 0)
            elif a and g > r and g > b:  # despill fringe
                px[x, y] = (r, max(r, b), b, a)
    return im


def quantise_rgba(im: Image.Image, colors: int = 16) -> Image.Image:
    alpha = im.getchannel('A')
    rgb = im.convert('RGB')
    pal = rgb.quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    out = pal.convert('RGBA')
    out.putalpha(alpha)
    return out


def scale_factor(im: Image.Image) -> float:
    bbox = im.getbbox()
    body_h = bbox[3] - bbox[1]
    return CHAR_TARGET_H / body_h


def frame_pose(im: Image.Image, factor: float) -> Image.Image:
    bbox = im.getbbox()
    crop = im.crop(bbox)
    w = max(1, round(crop.width * factor))
    h = max(1, round(crop.height * factor))
    crop = crop.resize((w, h), Image.LANCZOS)
    frame = Image.new('RGBA', (FRAME_W, FRAME_H), (0, 0, 0, 0))
    frame.paste(crop, ((FRAME_W - w) // 2, FEET_Y - h), crop)
    return frame


# Frames generated facing left get flipped so every pose faces RIGHT — the
# direction of travel toward the finish. Measured per frame with dark-feature
# centroid + sprint-lean geometry (vision is unreliable for this); kid-win is a
# symmetric front-facing celebration and stays as generated.
MIRROR = {
    ('kid', 'run-a'), ('kid', 'run-b'), ('kid', 'jump'), ('kid', 'stumble'),
    ('dolphin', 'run-c'),
}

def process_char(name: str, poses: list[str]) -> None:
    cleaned = {}
    for pose in poses:
        im = Image.open(RAW / f'{name}-{pose}.png').convert('RGBA')
        cleaned[pose] = flood_bg(im)
    factor = scale_factor(cleaned['win'])
    for pose, im in cleaned.items():
        framed = frame_pose(im, factor)
        if (name, pose) in MIRROR:
            framed = framed.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        framed = quantise_rgba(framed)
        dest = OUT / f'{name}-{pose}.png'
        framed.save(dest)
        print(f'{dest.name}: {framed.size} factor={factor:.3f}')


def process_hurdle() -> None:
    im = flood_bg(Image.open(RAW / 'hurdle.png').convert('RGBA'))
    bbox = im.getbbox()
    crop = im.crop(bbox)
    f = HURDLE_TARGET_H / crop.height
    crop = crop.resize((max(1, round(crop.width * f)), HURDLE_TARGET_H), Image.LANCZOS)
    frame = Image.new('RGBA', (HURDLE_FRAME_W, HURDLE_FRAME_H), (0, 0, 0, 0))
    frame.paste(crop, ((HURDLE_FRAME_W - crop.width) // 2, HURDLE_FRAME_H - crop.height), crop)
    frame = quantise_rgba(frame)
    frame.save(OUT / 'hurdle.png')
    print(f'hurdle.png: {frame.size}')


def process_bg() -> None:
    im = Image.open(RAW / 'stadium.png').convert('RGB')
    im = im.resize((BG_W, BG_H), Image.LANCZOS).quantize(colors=32, method=Image.Quantize.MEDIANCUT)
    im.save(OUT / 'stadium.png')
    print(f'stadium.png: {im.size}')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    process_char('kid', ['run-a', 'run-b', 'run-c', 'jump', 'stumble', 'win'])
    process_char('dolphin', ['run-a', 'run-b', 'run-c', 'jump', 'stumble', 'win'])
    process_hurdle()
    process_bg()


if __name__ == '__main__':
    sys.exit(main())
