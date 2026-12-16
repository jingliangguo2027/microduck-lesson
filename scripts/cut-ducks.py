# The ducks of the first two stations (src/stages) stand free: no title, no
# background, no sparkles, no shadow. Cut from the lesson's own pictures:
#   python3 scripts/cut-ducks.py     (needs Pillow, numpy and cwebp)
import subprocess, tempfile, pathlib
from collections import deque
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "public/lesson/img", ROOT / "public/stages"
POSES = {"stand": "mascot/aha", "step": "mascot/hello", "happy": "mascot/success",
         "fall": "mascot/fall", "walk": "state/s3"}
S = 1024


def flood(ok, seeds):
    seen = np.zeros_like(ok); q = deque(p for p in seeds if ok[p])
    for p in q: seen[p] = True
    while q:
        y, x = q.popleft()
        for v, u in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= v < S and 0 <= u < S and ok[v, u] and not seen[v, u]:
                seen[v, u] = True; q.append((v, u))
    return seen


def biggest(mask):
    best, left = np.zeros_like(mask), mask.copy()
    while left.any():
        p = tuple(np.argwhere(left)[0]); one = flood(left, [p]); left &= ~one
        if one.sum() > best.sum(): best = one
    return best


OUT.mkdir(exist_ok=True)
for name, src in POSES.items():
    im = Image.open(SRC / f"{src}.webp").convert("RGB").resize((S, S), Image.LANCZOS)
    a = np.asarray(im).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    border = [(y, x) for y in range(S) for x in (0, S - 1)] + [(y, x) for x in range(S) for y in (0, S - 1)]
    bg = np.median([a[p] for p in border], axis=0)
    like = np.sqrt(((a - bg) ** 2).sum(-1)) < 34
    # the shadow: the background's own hue, darker (the feet are far more yellow)
    lum = a.mean(-1) / bg.mean()
    off = np.abs(a / a.sum(-1, keepdims=True).clip(1) - bg / bg.sum()).sum(-1)
    shade = (lum > 0.5) & (lum < 0.97) & (off < 0.085) & (np.arange(S)[:, None] > S * 0.78)
    out = flood(like | shade, border)
    # background shut in between the legs
    rest = (like | shade) & ~out & (np.arange(S)[:, None] > S * 0.6)
    while rest.any():
        p = tuple(np.argwhere(rest)[0]); one = flood(rest, [p]); rest &= ~one
        if one.sum() > 90: out |= one
    duck = biggest(~out)
    al = np.asarray(Image.fromarray((duck * 255).astype("uint8")).resize((S * 2, S * 2), Image.BICUBIC).resize((S, S), Image.BOX)).astype(float)
    ys, xs = np.where(duck)
    pic = Image.fromarray(np.dstack([a, al]).astype("uint8"), "RGBA").crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    with tempfile.NamedTemporaryFile(suffix=".png") as t:
        pic.save(t.name)
        subprocess.run(["cwebp", "-quiet", "-q", "86", t.name, "-o", str(OUT / f"duck-{name}.webp")], check=True)
    print(name, pic.size)
