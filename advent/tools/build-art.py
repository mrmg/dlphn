#!/usr/bin/env python3
"""Advent art pipeline: source PNGs (advent/art-src/out) -> web textures (public/advent/art).

For every piece of relief art this writes
  <name>.webp        colour, full size
  <name>@512.webp    colour, half size (phones)
  <name>-n.webp      tangent-space normal map (from estimated depth + fine luma detail)
  <name>-h.png       8-bit height map, small; baked into the mesh on the CPU at load

Depth comes from Depth Anything V2 (monocular), detrended so the door's flat ground is level.
Run:  python3 advent/tools/build-art.py [names...]
"""
import sys, os, glob
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-src', 'out')
REF = os.path.join(ROOT, 'art-src', 'ref')
OUT = os.path.join(os.path.dirname(ROOT), 'public', 'advent', 'art')
os.makedirs(OUT, exist_ok=True)

_pipe = None
def depth_of(img):
    global _pipe
    if _pipe is None:
        import torch
        from transformers import pipeline
        dev = 0 if torch.cuda.is_available() else -1
        _pipe = pipeline('depth-estimation', model='depth-anything/Depth-Anything-V2-Base-hf', device=dev)
    out = _pipe(img.convert('RGB'))
    d = out['predicted_depth']
    d = d.squeeze().float().cpu().numpy()
    return d  # larger = nearer


def blur(a, sigma):
    import torch
    import torch.nn.functional as F
    r = max(1, int(sigma * 3 + 0.5))
    x = torch.arange(-r, r + 1, dtype=torch.float32)
    k = torch.exp(-x * x / (2 * sigma * sigma)); k = k / k.sum()
    t = torch.from_numpy(np.ascontiguousarray(a, dtype=np.float32))[None, None]
    t = F.conv2d(F.pad(t, (r, r, 0, 0), mode='replicate'), k[None, None, None, :])
    t = F.conv2d(F.pad(t, (0, 0, r, r), mode='replicate'), k[None, None, :, None])
    return t[0, 0].numpy()


def resize_f(a, size):
    im = Image.fromarray(a.astype(np.float32), mode='F')
    return np.asarray(im.resize(size, Image.BICUBIC), dtype=np.float32)


def height_map(img, alpha=None, work=768):
    """Returns float height in roughly [-0.2, 1], 0 = the flat ground of the piece."""
    w, h = img.size
    s = work / max(w, h)
    size = (max(8, round(w * s)), max(8, round(h * s)))
    d = resize_f(depth_of(img), size)
    yy, xx = np.mgrid[0:size[1], 0:size[0]].astype(np.float32)
    mask = np.ones_like(d, dtype=bool)
    if alpha is not None:
        mask = np.asarray(alpha.resize(size, Image.BILINEAR), dtype=np.float32) > 128
    # Fit a plane to the lower half of the depth values (the ground), remove camera tilt.
    lo = d < np.percentile(d[mask], 55)
    sel = lo & mask
    A = np.stack([xx[sel], yy[sel], np.ones(sel.sum(), dtype=np.float32)], axis=1)
    coef, *_ = np.linalg.lstsq(A, d[sel], rcond=None)
    d = d - (coef[0] * xx + coef[1] * yy + coef[2])
    ground = np.median(d[sel])
    top = np.percentile(d[mask], 99.3)
    hgt = (d - ground) / max(1e-6, top - ground)
    hgt = np.clip(hgt, -0.25, 1.0)
    hgt = blur(hgt, 1.2)
    # Fine chisel detail from luminance (high-pass), kept subtle.
    luma = np.asarray(img.convert('L').resize(size, Image.LANCZOS), dtype=np.float32) / 255.0
    detail = luma - blur(luma, 3.0)
    hgt = hgt + np.clip(detail, -0.2, 0.2) * 0.10
    if alpha is not None:
        hgt = np.where(mask, hgt, 0.0)
    return hgt


def normal_from_height(hgt, strength):
    gy, gx = np.gradient(hgt)
    nx, ny, nz = -gx * strength, gy * strength, np.ones_like(hgt)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], axis=2)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8), 'RGB')


def save_height(hgt, path, size):
    # 0 level stored at 51 (= 0.2 * 255) so small negative carving survives.
    a = ((hgt + 0.25) / 1.25 * 255).clip(0, 255).astype(np.uint8)
    Image.fromarray(a, 'L').resize(size, Image.LANCZOS).save(path, optimize=True)


def process(name, src, full, relief=True, normal_strength=None):
    img = Image.open(src)
    has_alpha = img.mode in ('RGBA', 'LA') and np.asarray(img.getchannel('A')).min() < 250
    alpha = img.getchannel('A') if has_alpha else None
    img = img.convert('RGBA' if has_alpha else 'RGB')
    w, h = img.size
    s = full / (w if name.startswith('door') else max(w, h))
    fsize = (round(w * s), round(h * s))
    col = img.resize(fsize, Image.LANCZOS) if s != 1 else img
    col.save(os.path.join(OUT, f'{name}.webp'), quality=90, method=6)
    half = (fsize[0] // 2, fsize[1] // 2)
    col.resize(half, Image.LANCZOS).save(os.path.join(OUT, f'{name}@512.webp'), quality=86, method=6)
    if relief:
        hgt = height_map(img, alpha)
        nsize = (max(half[0], 512 * fsize[0] // max(fsize)), max(half[1], 512 * fsize[1] // max(fsize)))
        hn = resize_f(hgt, nsize)
        normal_from_height(hn, normal_strength or 14.0 * nsize[0] / 512).save(
            os.path.join(OUT, f'{name}-n.webp'), quality=92, method=6)
        hs = (192 if name.startswith('door') else 512) / max(fsize)
        save_height(hgt, os.path.join(OUT, f'{name}-h.png'), (round(fsize[0] * hs), round(fsize[1] * hs)))
    else:
        luma = np.asarray(col.convert('L'), dtype=np.float32) / 255.0
        hgt = luma - blur(luma, 6.0)
        normal_from_height(resize_f(hgt, half), 5.0).save(os.path.join(OUT, f'{name}-n.webp'), quality=92, method=6)
    print('ok', name, fsize, 'alpha' if has_alpha else '')


def main():
    want = set(sys.argv[1:])
    jobs = []
    for n in range(1, 26):
        name = f'door-{n:02d}'
        src = os.path.join(SRC, name + '.png')
        if not os.path.exists(src):
            src = os.path.join(REF, name + '.png')  # low-res stand-in until the art lands
        jobs.append((name, src, 1024, True))
    jobs.append(('pediment', os.path.join(SRC, 'pediment.png'), 2048, True))
    jobs.append(('wood', os.path.join(SRC, 'wood-tile.png'), 1024, False))
    for bd in ('backdrop', 'backdrop-portrait'):
        jobs.append((bd, os.path.join(SRC, bd + '.png'), 2560, 'flat'))
    for f in sorted(glob.glob(os.path.join(SRC, 'sprite-*.png'))):
        jobs.append((os.path.basename(f)[:-4], f, 512, None))
    for name, src, full, relief in jobs:
        if want and name not in want:
            continue
        if not os.path.exists(src):
            print('missing', name)
            continue
        if relief == 'flat':  # backdrop: colour only, no alpha
            img = Image.open(src).convert('RGB')
            img.thumbnail((full, full), Image.LANCZOS)
            img.save(os.path.join(OUT, f'{name}.webp'), quality=84, method=6)
            print('ok', name, img.size)
            continue
        if relief is None:  # plain sprite: colour only
            img = Image.open(src).convert('RGBA')
            img.thumbnail((full, full), Image.LANCZOS)
            img.save(os.path.join(OUT, f'{name}.webp'), quality=90, method=6)
            print('ok', name)
            continue
        process(name, src, full, relief)


if __name__ == '__main__':
    main()
