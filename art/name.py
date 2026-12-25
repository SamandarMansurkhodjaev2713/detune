# The name as outlines: six letters of very different widths, the way one word is squeezed and stretched by a
# detuned press. Outlines are there in the first paint, and look the same in a browser that cannot give every
# letter of a word a width of its own.
#   python3 art/name.py      needs fonttools and brotli; writes src/pages/name.ts
import json

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FACE = 'public/fonts/anybody.woff2'
WIDTHS = [62, 74, 100, 150, 122, 80]
# clear paper after each letter, thousandths of the size: by eye, a slanted or open side needs less of it
AFTER = [42, 40, 58, 74, 56, 0]
# paper before the first letter and after the last one
SIDE = 14
# one line is 0.74 of the size high
HIGH = 740

upem = TTFont(FACE)['head'].unitsPerEm
k = 1000 / upem
rows = []
for i, (letter, width) in enumerate(zip('DETUNE', WIDTHS)):
    one = instancer.instantiateVariableFont(TTFont(FACE), {'wght': 900, 'wdth': width})
    glyphs = one.getGlyphSet()
    glyph = glyphs[one.getBestCmap()[ord(letter)]]
    ink = BoundsPen(glyphs)
    glyph.draw(ink)
    x0, _, x1, _ = ink.bounds
    up, down = one['hhea'].ascent, one['hhea'].descent
    base = (HIGH / k - (up - down)) / 2 + up
    left = SIDE if i == 0 else 0
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyph.draw(TransformPen(pen, (k, 0, 0, -k, left - x0 * k, base * k)))
    wide = round(left + (x1 - x0) * k + (AFTER[i] if i < 5 else SIDE))
    rows.append(f"  [{wide}, {json.dumps(pen.getCommands())}],".replace('"', "'"))
    print(letter, 'ink', round((x1 - x0) * k), 'box', wide)
print('whole', sum(int(r.split('[')[1].split(',')[0]) for r in rows))
with open('src/pages/name.ts', 'w') as f:
    f.write('/** Written by art/name.py: how wide each letter of the name is, thousandths of the size, and its outline. */\n')
    f.write('export const LETTERS: [number, string][] = [\n' + '\n'.join(rows) + '\n];\n')
