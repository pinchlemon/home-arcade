"""Hedron Sans: Chakra Petch with Hedron's edits. python3 build_final.py OUT_DIR"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fontTools.ttLib import TTFont
from fontTools import subset
import custom
EDITS = ['tab', 'dot-ring', 'R-diag', 'G-sharp']
U = list(range(0x20, 0x7f)) + list(range(0xa0, 0x100)) + [0x131, 0x152, 0x153, 0x2bb, 0x2bc, 0x2c6, 0x2da, 0x2dc] + list(range(0x2000, 0x2070)) + [0x20ac, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2215]
FAM = 'Hedron Sans'
def rename(f, style):
    n = f['name']
    for i in (1, 2, 3, 4, 6, 16, 17):
        n.removeNames(nameID=i)
    ps = 'HedronSans-' + style
    for i, v in ((1, FAM if style in ('Regular', 'Bold') else f'{FAM} {style}'), (2, style if style in ('Regular', 'Bold') else 'Regular'),
                 (3, ps + ';1.0'), (4, f'{FAM} {style}'), (6, ps), (16, FAM), (17, style)):
        n.setName(v, i, 3, 1, 0x409)
    n.setName('Hedron Sans is Chakra Petch (Cadson Demak) with equal-width digits, a pentagon middle dot, a straight-legged R and a sharp-cornered G.', 10, 3, 1, 0x409)
src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
out = sys.argv[1]
for w in ('Regular', 'Medium', 'SemiBold', 'Bold'):
    f = TTFont(os.path.join(src, f'ChakraPetch-{w}.ttf')); custom.apply(f, EDITS); rename(f, w)
    o = subset.Options(); o.layout_features = ['*']; o.flavor = 'woff2'; o.name_IDs = ['*']; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=U); s.subset(f); f.flavor = 'woff2'
    f.save(os.path.join(out, f'HedronSans-{w}.woff2')); print('built', w)
