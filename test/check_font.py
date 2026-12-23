"""Compare fonts cut by src/sfnt.js with fontTools, the standard library for this.
Usage: python test/check_font.py   (needs fonttools and node)
"""
import os, subprocess, tempfile
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import DecomposingRecordingPen

here = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(here, "../font/base.ttf")
worst = 0
for wght, wdth, ytlc, sp in [(400, 100, 514, 0), (100, 50, 416, 0), (1000, 151, 570, 0), (733, 71, 545, 0), (250, 128, 440, 0), (560, 92, 530, .06), (300, 120, 560, -.02)]:
    out = os.path.join(tempfile.mkdtemp(), "a.ttf")
    subprocess.check_call(["node", os.path.join(here, "cut.js"), out, *map(str, (wght, wdth, ytlc, sp))])
    ours = TTFont(out, checkChecksums=2)
    ref = instancer.instantiateVariableFont(TTFont(base), dict(wght=wght, wdth=wdth, YTLC=ytlc))
    gap = off = 0
    extra = round(sp * 2048)
    for g in ref.getGlyphOrder():
        wa, wb = ours["hmtx"][g][0], ref["hmtx"][g][0]
        off = max(off, abs(wa - wb - (extra if wb else 0)))
        pens = []
        for f in (ours, ref):
            gs = f.getGlyphSet(); p = DecomposingRecordingPen(gs); gs[g].draw(p); pens.append(p.value)
        assert [a for a, _ in pens[0]] == [a for a, _ in pens[1]], g
        want = extra / 2
        for (_, a), (_, b) in zip(*pens):
            for u, v in zip(a, b):
                if u is None: continue
                dx = u[0] - v[0]
                base_dx = want if wb else dx if abs(dx) < 1.5 or abs(dx - want) < 1.5 else 0
                e = max(abs(dx - base_dx), abs(u[1] - v[1]))
                if e > 3: print("  ", g, u, v)
                gap = max(gap, e)
    print(f"wght {wght} wdth {wdth} x-height {ytlc} spacing {sp}: outline differs by at most {gap} units, width by {off} (2048 units = 1 em)")
    worst = max(worst, gap, off)
assert worst <= 3, worst
print("OK")
