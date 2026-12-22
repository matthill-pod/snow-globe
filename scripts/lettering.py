# Sets the four new Snow Globe segment logos from letters cut out of the existing hand-lettered artwork.
# Usage: python3 scripts/lettering.py content/lettering <out dir>
import sys, numpy as np
from PIL import Image
from scipy import ndimage
SRC, OUT = sys.argv[1], sys.argv[2]
CAP = 240  # target cap height in px
srcs = {}
for name, cap in [('gear', 347), ('forecast', 268), ('stacked', 470), ('stacked_small', 148)]:
    file = 'stacked' if name.startswith('stacked') else name
    a = np.array(Image.open(f'{SRC}/{file}.png').convert('RGBA'))[:, :, 3].astype(np.float32) / 255
    lab, _ = ndimage.label(a > 0.4)
    srcs[name] = (a, lab, ndimage.find_objects(lab), cap)

def glyph(src, idx, flipx=False):
    a, lab, objs, cap = srcs[src]
    sl = objs[idx - 1]
    m = ndimage.binary_dilation(lab[sl] == idx, iterations=3)
    g = a[sl] * m
    s = CAP / cap
    im = Image.fromarray((g * 255).astype('uint8')).resize((max(1, round(g.shape[1] * s)), max(1, round(g.shape[0] * s))), Image.LANCZOS)
    g = np.array(im).astype(np.float32) / 255
    return g[:, ::-1] if flipx else g

def runs(row, t=0.5):
    on = row > t; r = []; start = None
    for x, v in enumerate(on):
        if v and start is None: start = x
        if not v and start is not None: r.append((start, x)); start = None
    if start is not None: r.append((start, len(on)))
    return r

def make_P():
    r = glyph('forecast', 36).copy(); h, w = r.shape
    # stem = left run in the bottom rows; erase everything right of it below the bowl
    stem_right = max(runs(r[int(h * .9)])[0][1], runs(r[int(h * .8)])[0][1]) + 2
    # bowl closes where the row's right-hand run touches the stem again: find first row below 45% with 1 run
    cut = int(h * .58)
    r[cut:, stem_right:] = 0
    return r

def make_V(src='gear', idx=3):
    a = glyph(src, idx).copy(); h, w = a.shape
    two = [len(runs(a[y])) >= 2 for y in range(h)]
    # crossbar band: rows (in the lower 75%) that are a single run between two-run rows
    ys = [y for y in range(int(h * .35), int(h * .85)) if not two[y]]
    if ys:
        y0, y1 = min(ys) - 4, max(ys) + 4
        above = runs(a[y0 - 3]); below = runs(a[y1 + 3])
        for y in range(y0, y1 + 1):
            t = (y - y0) / max(1, y1 - y0)
            gl = round(above[0][1] * (1 - t) + below[0][1] * t); gr = round(above[-1][0] * (1 - t) + below[-1][0] * t)
            a[y, gl + 1:gr - 1] = 0
    return a[::-1, :]

def make_H(i_src=('gear', 8), e_src=('gear', 4)):
    i1 = glyph(*i_src); i2 = glyph(*i_src, flipx=True)
    e = glyph(*e_src); eh, ew = e.shape
    # E's middle arm: rows 40%..62%, to the right of the stem
    band = e[int(eh * .40):int(eh * .62)]
    rows_on = [y for y in range(band.shape[0]) if len(runs(band[y])) >= 1 and runs(band[y])[-1][1] > ew * .55]
    arm = band[min(rows_on):max(rows_on) + 1, int(ew * .42):]
    W = round(CAP * .72); h = max(i1.shape[0], i2.shape[0])
    c = np.zeros((h, W), np.float32)
    c[:i1.shape[0], :i1.shape[1]] = np.maximum(c[:i1.shape[0], :i1.shape[1]], i1)
    c[:i2.shape[0], W - i2.shape[1]:] = np.maximum(c[:i2.shape[0], W - i2.shape[1]:], i2)
    gap0, gap1 = i1.shape[1] - 8, W - i2.shape[1] + 8
    bar = np.array(Image.fromarray((arm * 255).astype('uint8')).resize((gap1 - gap0, arm.shape[0]), Image.LANCZOS)).astype(np.float32) / 255
    y = round(h * .44)
    c[y:y + bar.shape[0], gap0:gap1] = np.maximum(c[y:y + bar.shape[0], gap0:gap1], bar)
    return c

def make_Y():
    v = make_V('forecast', 38); h, w = v.shape
    top = v[:int(h * .62)]
    # where do the arms end up at the crop? centre the stem under them
    r = runs(top[-1]); cx = (r[0][0] + r[-1][1]) // 2 if r else w // 2
    stem = glyph('gear', 8); sh, sw = stem.shape
    stem = stem[int(sh * .45):]
    H = CAP; c = np.zeros((H, max(w, cx + sw)), np.float32)
    c[:top.shape[0], :w] = top
    y0 = H - stem.shape[0]; x0 = max(0, cx - sw // 2)
    c[y0:y0 + stem.shape[0], x0:x0 + sw] = np.maximum(c[y0:y0 + stem.shape[0], x0:x0 + sw], stem)
    return c

G = {
 'A': [('gear', 3), ('forecast', 38)], 'B': [('stacked', 14)], 'C': [('gear', 5), ('gear', 6), ('forecast', 43)],
 'D': [('forecast', 30)], 'E': [('gear', 4), ('gear', 9), ('gear', 10), ('forecast', 41)], 'G': [('gear', 1)],
 'I': [('gear', 8)], 'L': [('stacked', 17)], 'M': [('stacked_small', 5)], 'N': [('gear', 7), ('forecast', 28)],
 'O': [('forecast', 33), ('forecast', 37)], 'R': [('gear', 2), ('forecast', 36)], 'S': [('gear', 11), ('forecast', 31), ('forecast', 42)],
 'T': [('forecast', 39), ('stacked_small', 3)], 'W': [('forecast', 27)],
}
SYN = {'P': make_P, 'V': make_V, 'H': make_H, 'Y': make_Y}
cache = {}
def letter(ch, n):
    if ch in SYN:
        if ch not in cache: cache[ch] = SYN[ch]()
        g = cache[ch]; return g[:, ::-1] if (ch == 'H' and n % 2) else g
    opts = G[ch]; src = opts[n % len(opts)]
    return glyph(*src, flipx=(ch == 'M' and n % 2 == 1))

def setline(text, scale=1.0, track=0.035):
    count = {}; parts = []
    for ch in text:
        if ch == ' ': parts.append(None); continue
        k = count.get(ch, 0); count[ch] = k + 1
        parts.append(letter(ch, k))
    gap = round(CAP * track); space = round(CAP * .22)
    H = max(p.shape[0] for p in parts if p is not None)
    W = sum((p.shape[1] + gap) if p is not None else space for p in parts)
    c = np.zeros((H, W), np.float32); x = 0
    for p in parts:
        if p is None: x += space; continue
        y = (H - p.shape[0]) // 2
        c[y:y + p.shape[0], x:x + p.shape[1]] = np.maximum(c[y:y + p.shape[0], x:x + p.shape[1]], p); x += p.shape[1] + gap
    if scale != 1.0:
        c = np.array(Image.fromarray((c * 255).astype('uint8')).resize((round(W * scale), round(H * scale)), Image.LANCZOS)).astype(np.float32) / 255
    return c

def stack(lines, lead=0.06):
    W = max(l.shape[1] for l in lines); gap = round(CAP * lead)
    H = sum(l.shape[0] for l in lines) + gap * (len(lines) - 1)
    c = np.zeros((H, W), np.float32); y = 0
    for l in lines:
        x = (W - l.shape[1]) // 2; c[y:y + l.shape[0], x:x + l.shape[1]] = l; y += l.shape[0] + gap
    return c

def save(arr, name):
    pad = 12; a = np.pad(arr, pad)
    rgba = np.zeros(a.shape + (4,), np.uint8); rgba[..., :3] = 255; rgba[..., 3] = (np.clip(a, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(rgba).save(f'{OUT}/{name}.png'); print(name, rgba.shape[1], 'x', rgba.shape[0])

save(stack([setline('THE', .46), setline('COLD OPEN')]), 'logo-cold-open')
save(stack([setline('COMMENTARY'), setline('BOOTH')]), 'logo-commentary-booth')
save(stack([setline('THE', .46), setline('INTERVIEW')]), 'logo-interview')
save(stack([setline('COMPETITION'), setline('HIGHLIGHTS')]), 'logo-competition-highlights')
