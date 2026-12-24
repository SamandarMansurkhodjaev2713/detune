# The five letters of DETUNE, cut out of the typeface with their widths still movable: under a kilobyte, so the
# name stands in the page itself and is set in its own letters from the first paint.
#   python3 art/name.py      needs fonttools and brotli; prints the rule for main.css
import base64
import io

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FACE = 'public/fonts/anybody.woff2'
WIDTHS = [62, 74, 100, 150, 122, 80]

upem = TTFont(FACE)['head'].unitsPerEm
line = 0
for letter, width in zip('DETUNE', WIDTHS):
    one = instancer.instantiateVariableFont(TTFont(FACE), {'wght': 900, 'wdth': width})
    line += one['hmtx'][one.getBestCmap()[ord(letter)]][0]
print('the word is', line / upem, 'em long before the letters are moved together')

face = instancer.instantiateVariableFont(TTFont(FACE), {'wght': 900, 'wdth': (min(WIDTHS), max(WIDTHS))})
o = subset.Options()
o.flavor = 'woff2'
o.layout_features = []
o.name_IDs = []
o.hinting = False
o.drop_tables += ['STAT', 'GDEF', 'GPOS', 'GSUB', 'MVAR']
s = subset.Subsetter(o)
s.populate(text='DETUN')
s.subset(face)
face.flavor = 'woff2'
out = io.BytesIO()
face.save(out)
print(f"src: url('data:font/woff2;base64,{base64.b64encode(out.getvalue()).decode()}') format('woff2');")
