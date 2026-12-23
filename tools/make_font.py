"""Cut Roboto Flex down to the three axes the page tunes.
Usage: python tools/make_font.py roboto-flex-latin-full-normal.woff2 font/base.ttf
Needs: pip install fonttools brotli
Input comes from the npm package @fontsource-variable/roboto-flex.
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = sys.argv[1:3]
KEEP = {"wght": (100, 400, 1000), "wdth": (50, 100, 151), "YTLC": (416, 514, 570)}
font = TTFont(src)
limits = {a.axisTag: KEEP.get(a.axisTag, a.defaultValue) for a in font["fvar"].axes}
font = instancer.instantiateVariableFont(font, limits)

# Kerning that varies would need a much bigger font writer in the page, so
# keep the regular kerning for every shape.
static = instancer.instantiateVariableFont(
    TTFont(src), {a.axisTag: a.defaultValue for a in TTFont(src)["fvar"].axes})
font["GPOS"] = static["GPOS"]
font["GDEF"] = static["GDEF"]
for tag in ("HVAR", "MVAR", "STAT"):
    if tag in font:
        del font[tag]

NAMES = {1: "Fit to Print Base", 2: "Regular", 3: "FitToPrintBase", 4: "Fit to Print Base", 6: "FitToPrintBase-Regular"}
name = font["name"]
name.names = [n for n in name.names if n.nameID in (0, 13, 14)]
for i, s in NAMES.items():
    name.setName(s, i, 3, 1, 0x409)
fvar = font["fvar"]
fvar.instances = []
for a in fvar.axes:
    a.axisNameID = 2
font.flavor = None
font.save(out)
print(out, font["maxp"].numGlyphs, "glyphs", [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in fvar.axes])
