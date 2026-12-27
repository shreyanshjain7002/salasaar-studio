"""Turns the rendered PNGs in out/ into the web files the site loads."""
import glob, os, shutil, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = (sys.argv[1] if len(sys.argv) > 1 else HERE + '/out') + '/'
WEB = os.path.normpath(HERE + '/../../frontend/public/film') + '/'


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


for prefix, folder, count in (('l', 'wide', 60), ('p', 'tall', 44)):
    os.makedirs(WEB + folder, exist_ok=True)
    for i in range(count):
        src, dst = f'{OUT}{prefix}{i:03d}.png', f'{WEB}{folder}/{i:03d}.webp'
        if os.path.exists(src):
            Image.open(src).convert('RGB').save(dst, quality=84 if i == 0 else 72, method=5)
    print(folder, len(os.listdir(WEB + folder)), sum(map(os.path.getsize, glob.glob(f'{WEB}{folder}/*'))) // 1024, 'KB')

for k in range(1, 7):
    src = f'{OUT}svc{k}.png'
    if not os.path.exists(src):
        continue
    img = Image.open(src).convert('RGBA')
    if k == 6:
        img.resize((1200, 1200), Image.LANCZOS).save(WEB + 'crane.webp', quality=84, method=6)
        continue
    px = np.asarray(img).copy()
    h, w = px.shape[:2]
    x0, y0, x1, y1 = Image.fromarray(((px[..., 3] > 235) * 255).astype('uint8')).getbbox()
    box = (max(0, x0 - int(.1 * w)), max(0, y0 - int(.03 * h)), min(w, x1 + int(.04 * w)), min(h, y1 + int(.09 * h)))
    # Shadows fade out before the picture's edge, so it never shows on the coloured page
    px = px[box[1]:box[3], box[0]:box[2]]
    h, w = px.shape[:2]
    x, y = np.arange(w) / w, np.arange(h) / h
    fade = np.minimum(smooth(x / .09), smooth((1 - x) / .035))[None] * smooth((1 - y) / .075)[:, None]
    px[..., 3] = (px[..., 3] * fade).astype('uint8')
    Image.fromarray(px).save(f'{WEB}service-{k}.webp', quality=86, method=6)
    print('service', k, (w, h))

for folder, frame in (('wide', 20), ('tall', 11)):
    src = f'{WEB}{folder}/{frame:03d}.webp'
    if os.path.exists(src):
        shutil.copy(src, f'{WEB}closing-{folder}.webp')
Image.open(OUT + 'l000.png').convert('RGB').crop((0, 27, 1440, 783)).resize((1200, 630)).save(WEB + 'share.jpg', quality=84)
