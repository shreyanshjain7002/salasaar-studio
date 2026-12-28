"""Turns the rendered PNGs in out/ into the web files the site loads. python pack.py [folder with the PNGs]"""
import glob, os, shutil, subprocess, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = (sys.argv[1] if len(sys.argv) > 1 else HERE + '/out') + '/'
WEB = os.path.normpath(HERE + '/../../frontend/public/film') + '/'


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def folder(name):
    os.makedirs(WEB + name, exist_ok=True)
    return WEB + name + '/'


def total(name):
    files = glob.glob(f'{WEB}{name}/*.webp')
    print(name, len(files), sum(map(os.path.getsize, files)) // 1024, 'KB')


# Full-screen films
for prefix, name, count, quality, first in (('l', 'wide', 145, 54, 22), ('p', 'tall', 89, 56, 14), ('sl', 'ship-wide', 56, 64, 0), ('sp', 'ship-tall', 36, 66, 0)):
    to = folder(name)
    for i in range(count):
        src = f'{OUT}{prefix}{first + i:03d}.png'
        if os.path.exists(src):
            Image.open(src).convert('RGB').save(f'{to}{i:03d}.webp', quality=82 if i == 0 else quality, method=5)
    total(name)

# The landing: the redrawn strip laid over the last frame, then made into a clip
for k, name in (('l', 'wide'), ('p', 'tall')):
    if not os.path.exists(f'{OUT}land{k}_143.png'):
        continue
    last = Image.open(f'{OUT}land{k}_143.png').convert('RGB')
    clip = subprocess.Popen(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % last.size, '-r', '60', '-i', '-',
         '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
         '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', f'{WEB}land-{name}.mp4'],
        stdin=subprocess.PIPE)
    for i in range(144):
        frame = last.copy()
        if i < 143:
            strip = Image.open(f'{OUT}land{k}_{i:03d}.png').convert('RGBA')
            solid = np.asarray(strip)[..., 3].max(0) > 0
            xs = np.flatnonzero(solid)
            x = np.arange(strip.width)
            soft = smooth(np.minimum(x - xs[0], xs[-1] - x) / 24)
            frame.paste(strip.convert('RGB'), (0, 0), Image.fromarray(np.repeat((soft * 255).astype('uint8')[None], strip.height, 0)))
        if i == 0:
            frame.save(f'{WEB}land-{name}.webp', quality=82, method=6)
        clip.stdin.write(frame.tobytes())
    clip.stdin.close()
    clip.wait()
    print(f'land-{name}', os.path.getsize(f'{WEB}land-{name}.mp4') // 1024, 'KB')

# Service containers, cropped to the area any of their stills touch
for k in range(1, 6):
    shots = [Image.open(f) for f in sorted(glob.glob(f'{OUT}o{k}_[0-9]*.png'))]
    if len(shots) < 14:
        continue
    boxes = [Image.fromarray(((np.asarray(s)[..., 3] > 235) * 255).astype('uint8')).getbbox() for s in shots]
    w, h = shots[0].size
    x0, y0, x1, y1 = (f(b[i] for b in boxes) for i, f in enumerate((min, min, max, max)))
    box = (max(0, x0 - int(.09 * w)), max(0, y0 - int(.03 * h)), min(w, x1 + int(.05 * w)), min(h, y1 + int(.1 * h)))
    to = folder(f'service-{k}')
    for i, shot in enumerate(shots):
        px = np.asarray(shot.crop(box)).copy()
        hh, ww = px.shape[:2]
        # Shadows fade out before the picture's edge, so it never shows on the coloured page
        x, y = np.arange(ww) / ww, np.arange(hh) / hh
        fade = np.minimum(smooth(x / .09), smooth((1 - x) / .05))[None] * smooth((1 - y) / .09)[:, None]
        px[..., 3] = (px[..., 3] * fade).astype('uint8')
        img = Image.fromarray(px)
        img.save(f'{to}{i:03d}.webp', quality=74, alpha_quality=80, method=5)
    img.save(f'{WEB}service-{k}.webp', quality=86, method=6)
    total(f'service-{k}')
    print('  size', img.size)

to = folder('crane')
for i in range(48):
    src = f'{OUT}c{i:03d}.png'
    if os.path.exists(src):
        Image.open(src).convert('RGBA').save(f'{to}{i:03d}.webp', quality=74, alpha_quality=80, method=5)
total('crane')

for src, dst, size, quality in (
    ('arch000', 'gallery-arch', (1200, 800), 82),
    *((f'box{i}000', f'box-{i}', (480, 205), 82) for i in range(6)),
    *((f'gate{n:02d}_000', f'doors-{n:02d}', (1800, 1900), 74) for n in range(2, 8)),
):
    if os.path.exists(f'{OUT}{src}.png'):
        Image.open(f'{OUT}{src}.png').resize(size, Image.LANCZOS).save(f'{WEB}{dst}.webp', quality=quality, method=6)

# The gallery's corrugated wall and carpet. Small on purpose: the browser stretches them, which keeps the
# walk light on graphics memory
ribs = np.array([[125, 14, 24], [91, 9, 17], [143, 21, 32], [125, 14, 24]], float)
x = (np.arange(400) % 25) / 25
wall = np.stack([np.interp(x, [0, .42, .85, 1], ribs[:, c]) for c in range(3)], -1)
shade = np.interp(np.arange(256) / 255, [0, .3, .7, 1], [.55, 1, 1, .4])
Image.fromarray((wall[None] * shade[:, None, None]).astype('uint8')).save(WEB + 'gallery-wall.webp', quality=86)
at = np.abs(np.arange(600) - 299.5) / 600
floor = np.where(at[:, None] < .232, [163, 18, 29], np.where(at[:, None] < .24, [224, 166, 58], [42, 18, 16]))
Image.fromarray(np.repeat(floor[None].astype('uint8'), 3000, 0)).save(WEB + 'gallery-floor.webp', lossless=True)

# Single pictures for sharing, printing and visitors who ask for less motion
for a, b in (('wide/000', 'closing-wide'), ('tall/002', 'closing-tall'), ('ship-wide/014', 'ship-wide-poster'), ('ship-tall/009', 'ship-tall-poster'), ('crane/000', 'crane')):
    if os.path.exists(f'{WEB}{a}.webp'):
        shutil.copy(f'{WEB}{a}.webp', f'{WEB}{b}.webp')
if os.path.exists(OUT + 'l022.png'):
    Image.open(OUT + 'l022.png').convert('RGB').crop((0, 27, 1440, 783)).resize((1200, 630)).save(WEB + 'share.jpg', quality=84)
if os.path.exists(OUT + 'hotspots.ts'):
    shutil.copy(OUT + 'hotspots.ts', HERE + '/../../frontend/src/site/hotspots.ts')
