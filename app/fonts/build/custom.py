"""Edits to Chakra Petch for Hedron. Each edit is drawn from the font's own measurements
(stem width, counters, corner cuts), so it matches every weight.

    apply(font, ['tab', 'zero-slash', 'dot-diamond', 'R-diag', 'G-sharp'])
"""
import math
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient


def contours(f, name):
    g = f['glyf']; gl = g[name]
    if gl.isComposite():
        gl = decomposed(f, name)
    if gl.numberOfContours <= 0:
        return []
    coords, ends, flags = gl.getCoordinates(g)
    out, s = [], 0
    for e in ends:
        out.append([tuple(coords[i]) for i in range(s, e + 1)]); s = e + 1
    return out


def decomposed(f, name):
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    gs = f.getGlyphSet(); rp = DecomposingRecordingPen(gs); gs[name].draw(rp)
    pen = TTGlyphPen(None); rp.replay(pen); return pen.glyph()


def put(f, name, polys, adv=None):
    """polys: list of point lists (outer shapes) or (outer, [holes]) tuples."""
    pen = TTGlyphPen(None)
    for p in polys:
        if isinstance(p, tuple):
            outer, holes = p
        else:
            outer, holes = p, []
        poly = orient(Polygon(outer, holes), sign=-1.0)       # outer clockwise for TrueType
        for ring in [poly.exterior] + list(poly.interiors):
            pts = [(round(x), round(y)) for x, y in ring.coords[:-1]]
            pen.moveTo(pts[0])
            for q in pts[1:]:
                pen.lineTo(q)
            pen.closePath()
    gl = pen.glyph(); f['glyf'][name] = gl
    gl.recalcBounds(f['glyf'])
    a = adv if adv is not None else f['hmtx'][name][0]
    f['hmtx'][name] = (a, gl.xMin if gl.numberOfContours else 0)


def raw(c):                       # keep existing contours as they are (already wound correctly)
    return [list(x) for x in c]


def put_raw(f, name, cs, adv=None):
    pen = TTGlyphPen(None)
    for c in cs:
        pen.moveTo(tuple(map(round, c[0])))
        for q in c[1:]:
            pen.lineTo(tuple(map(round, q)))
        pen.closePath()
    gl = pen.glyph(); f['glyf'][name] = gl; gl.recalcBounds(f['glyf'])
    a = adv if adv is not None else f['hmtx'][name][0]
    f['hmtx'][name] = (a, gl.xMin)


def stem(f):
    c = contours(f, 'l')[0]; xs = [p[0] for p in c]; return max(xs) - min(xs)


def shift(c, dx):
    return [(x + dx, y) for x, y in c]


DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']


def tabular(f):
    """All digits one width (the 0's), each drawing centred in it, and taken out of kerning."""
    W = f['hmtx']['zero'][0]
    for n in DIGITS:
        cs = contours(f, n); xs = [x for c in cs for x, _ in c]
        dx = (W - (max(xs) - min(xs))) / 2 - min(xs)
        put_raw(f, n, [shift(c, dx) for c in cs], W)
    unkern(f, set(DIGITS))


def unkern(f, names):
    for lk in f['GPOS'].table.LookupList.Lookup:
        for st in lk.SubTable:
            if lk.LookupType == 9:
                st = st.ExtSubTable
            if not hasattr(st, 'Format') or not hasattr(st, 'Coverage'):
                continue
            if st.Format == 1 and hasattr(st, 'PairSet'):
                keep_cov, keep_sets = [], []
                for g, ps in zip(st.Coverage.glyphs, st.PairSet):
                    if g in names:
                        continue
                    ps.PairValueRecord = [r for r in ps.PairValueRecord if r.SecondGlyph not in names]
                    ps.PairValueCount = len(ps.PairValueRecord)
                    keep_cov.append(g); keep_sets.append(ps)
                st.Coverage.glyphs = keep_cov; st.PairSet = keep_sets; st.PairSetCount = len(keep_sets)
            elif st.Format == 2:
                st.Coverage.glyphs = [g for g in st.Coverage.glyphs if g not in names]
                for cd in (st.ClassDef1, st.ClassDef2):
                    for g in list(cd.classDefs):
                        if g in names:
                            del cd.classDefs[g]


def counter(f, name):
    cs = contours(f, name); inner = min(cs, key=lambda c: Polygon(c).area)
    xs = [p[0] for p in inner]; ys = [p[1] for p in inner]
    return min(xs), min(ys), max(xs), max(ys)


def zero_mark(f, kind):
    s = stem(f); x0, y0, x1, y1 = counter(f, 'zero'); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    t = s * .82
    if kind == 'slash':
        a = (x1 - x0) / 2 - s * .55; b = (y1 - y0) * .2; h = t * 1.15
        mark = [(cx - a, cy - b), (cx - a + h, cy - b), (cx + a, cy + b), (cx + a - h, cy + b)]
    elif kind == 'bar':
        hh = (y1 - y0) * .2
        mark = [(cx - t / 2, cy - hh), (cx + t / 2, cy - hh), (cx + t / 2, cy + hh), (cx - t / 2, cy + hh)]
    else:  # diamond
        r = s * .95
        mark = [(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]
    cs = contours(f, 'zero')
    m = orient(Polygon(mark), sign=-1.0)
    put_raw(f, 'zero', cs + [[(x, y) for x, y in m.exterior.coords[:-1]]])


def dot(f, kind):
    c = contours(f, 'period')[0]; xs = [p[0] for p in c]; ys = [p[1] for p in c]
    size = max(xs) - min(xs); lsb = min(xs)
    pc = contours(f, 'periodcentered')[0]; cy = (min(p[1] for p in pc) + max(p[1] for p in pc)) / 2
    if kind == 'diamond':
        r = size * .7
        adv = round(2 * r + 2 * lsb * .9); cx = adv / 2
        put(f, 'periodcentered', [[(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]], adv)
    elif kind == 'pentagon':
        R = size * .66
        adv = round(2 * R + 2 * lsb * .9); cx = adv / 2
        pts = [(cx + R * math.sin(2 * math.pi * k / 5), cy - R * .05 + R * math.cos(2 * math.pi * k / 5)) for k in range(5)]
        put(f, 'periodcentered', [pts], adv)
    elif kind == 'ring':      # Hedron's pentagon face with a round hole
        R = size * 1.05; adv = round(2 * R + 2 * lsb * .9); cx = adv / 2
        outer = [(cx + R * math.sin(2 * math.pi * k / 5), cy - R * .06 + R * math.cos(2 * math.pi * k / 5)) for k in range(5)]
        r = R * .4
        hole = [(cx + r * math.cos(2 * math.pi * k / 32), cy + r * math.sin(2 * math.pi * k / 32)) for k in range(32)]
        put(f, 'periodcentered', [(outer, [hole])], adv)
    elif kind == 'icon':      # a pentagon face with a smaller upside-down one cut out: the icon's dodecahedron face
        R = size * 1.05; adv = round(2 * R + 2 * lsb * .9); cx = adv / 2
        P = lambda r, rot: [(cx + r * math.sin(2 * math.pi * k / 5 + rot), cy + r * math.cos(2 * math.pi * k / 5 + rot)) for k in range(5)]
        put(f, 'periodcentered', [(P(R, 0), [P(R * .45, math.pi)])], adv)


def R(f, kind):
    c0, c1 = contours(f, 'R')
    p = c0
    if kind == 'diag':        # a straight diagonal leg from the middle of the bowl to the baseline
        st = stem(f); y = p[4][1]
        mid = p[5][0] + (p[4][0] - p[5][0]) * .42; w = st * 1.3
        ob = (p[1][0] + st * .15, 0); ib = (ob[0] - w, 0)
        new = [ob, ib, (mid, y)] + p[5:13] + [(mid + w, y)]
    elif kind == 'cut':       # the leg's outer foot cut at 45°, like the font's own corners
        legw = p[1][0] - p[2][0]; k = legw * .55
        new = [p[0], (p[1][0], k), (p[1][0] - k, 0)] + p[2:13]
    put_raw(f, 'R', [new, c1])


def s_(f):
    return stem(f)


def G(f, kind):
    c = contours(f, 'G')[0]
    if kind in ('sharp', 'both'):    # square bottom-right corner: a hard spur
        c = c[:19] + [(c[19][0], 0)] + c[21:]
    if kind in ('term', 'both'):     # top terminal ends at the corner, cut square to the 45° stroke
        d = c[5][0] - c[6][0]
        c = c[:5] + [(c[6][0], c[4][1] - d)] + c[7:]
    put_raw(f, 'G', [c])


def apply(f, edits):
    for e in edits:
        if e == 'tab': tabular(f)
        elif e.startswith('zero-'): zero_mark(f, e[5:])
        elif e.startswith('dot-'): dot(f, e[4:])
        elif e.startswith('R-'): R(f, e[2:])
        elif e.startswith('G-'): G(f, e[2:])
    return f
