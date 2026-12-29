"""Makes shell/fonts from Inter and Open Runde: python3 scripts/fonts.py (needs fonttools and brotli).

They stand in for San Francisco where a browser can't use it. Their letters are nearly the same, but not their size or their
spacing, so both are set to what an iPhone measures. Apple spaces small text wider than big text, so the spacing goes on an
optical size axis, which browsers set to the size of the text by themselves.
"""
import hashlib
import io
import os
import urllib.request

from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._f_v_a_r import Axis
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib import instancer
from fontTools.varLib.models import normalizeValue, piecewiseLinearMap

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../shell/fonts")
INTER = "https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/inter/Inter%5Bopsz,wght%5D.ttf"
RUNDE = "https://raw.githubusercontent.com/lauridskern/open-runde/3e7ed7f3cdfa5523766db7e430066472615fc935/src/desktop/OpenRunde-{}.otf"
SHA256 = {
    "Inter%5Bopsz,wght%5D.ttf": "29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031",
    "OpenRunde-Regular.otf": "8398c8adfc2b41a21cd1c0e00dbbd81c2ce3877cc5c9843bebd3e0b7b43cfbcc",
    "OpenRunde-Medium.otf": "163b5e80e397da746081f94ee0a2314d17d256f2ee4a06998f48ce372b56f056",
    "OpenRunde-Semibold.otf": "39d6c706cfbb9cad2a7ea2bfdbe12c4384185d8625a21208a39cbdfe1ea1790c",
    "OpenRunde-Bold.otf": "995f115d11590c73ed95cd58bf12db0417f8757986d95c9be773faf1583310fd",
}

# Latin with its first extension, Romanian's comma letters and the capital sharp s, then punctuation, currencies and signs.
CHARACTERS = [*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x218, 0x21C), 0x2C6, 0x2C7, *range(0x2D8, 0x2DE), 0x1E9E,
              *range(0x2010, 0x2016), *range(0x2018, 0x201F), *range(0x2020, 0x2023), 0x2026, 0x202F, 0x2030, 0x2032, 0x2033,
              0x2039, 0x203A, 0x2044, 0x20A9, 0x20AA, 0x20AC, 0x20B9, 0x20BA, 0x20BD, 0x20BF, 0x2116, 0x2122, *range(0x2190, 0x2194),
              0x2212, 0x221E, 0x2248, 0x2260, 0x2264, 0x2265, 0x25CF]

# San Francisco's measures, in ems.
CAP_HEIGHT, ASCENT, DESCENT = 0.7046, 0.9521, 0.2412
# What to add after each letter, in thousandths of an em, so that text gets as wide as on an iPhone: by size, and by weight on
# top of that. Fitted to the widths in swiftui-web's Fixtures/Goldens (the rounded ones also to a screenshot).
INTER_SIZES = {10: 22, 11: 19, 12: 12, 13: 7, 15: -3, 17: -13, 20: -24, 22: -29, 28: -31, 34: -32, 40: -35}
RUNDE_SIZES = {11: 3, 13: -10, 17: -27, 20: -31, 22: -35, 28: -37}
WEIGHTS = {400: 0, 500: 9, 600: 12, 700: 21, 800: 40, 900: 40}
NORMAL = 17


def download(url):
    data = urllib.request.urlopen(url).read()
    name = url.rsplit("/", 1)[1]
    found = hashlib.sha256(data).hexdigest()
    if SHA256.get(name) != found:
        raise SystemExit(f"{name} is another file than expected: {found}")
    return TTFont(io.BytesIO(data))


def cut(font):
    options = subset.Options()
    options.layout_features = ["kern", "ccmp", "locl"]
    options.name_IDs = [0, 1, 2, 13, 14]
    options.drop_tables += ["MVAR", "STAT", "meta"]
    options.hinting = False
    options.glyph_names = False
    options.notdef_outline = True
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=CHARACTERS)
    cutter.subset(font)


def with_quadratic_curves(font):
    """Only fonts with these can have an axis without a new kind of table."""
    glyphs, order = font.getGlyphSet(), font.getGlyphOrder()
    glyf = newTable("glyf")
    glyf.glyphOrder, glyf.glyphs = order, {}
    for name in order:
        pen = TTGlyphPen(glyphs)
        glyphs[name].draw(Cu2QuPen(pen, max_err=1.5, reverse_direction=True))
        glyf.glyphs[name] = pen.glyph()
    del font["CFF "]
    font["loca"], font["glyf"] = newTable("loca"), glyf
    maxp = font["maxp"]
    maxp.tableVersion = 0x00010000
    for key in ["maxZones", "maxTwilightPoints", "maxStorage", "maxFunctionDefs", "maxInstructionDefs", "maxStackElements",
                "maxSizeOfInstructions", "maxComponentElements", "maxPoints", "maxContours", "maxCompositePoints",
                "maxCompositeContours", "maxComponentDepth"]:
        setattr(maxp, key, 0)
    maxp.maxZones = 1
    font["post"].formatType = 3.0
    font.sfntVersion = "\0\1\0\0"
    for name in order:
        glyf[name].recalcBounds(glyf)
        font["hmtx"][name] = (font["hmtx"][name][0], getattr(glyf[name], "xMin", 0))


def widen(font, character, amount):
    """Adds to both sides of a character that has the same letters around it."""
    name = font.getBestCmap()[ord(character)]
    glyph, (advance, left) = font["glyf"][name], font["hmtx"][name]
    amount = round(amount * font["head"].unitsPerEm / 2000)
    glyph.coordinates.translate((amount, 0))
    glyph.recalcBounds(font["glyf"])
    font["hmtx"][name] = (advance + 2 * amount, left + amount)


def steps(values, place):
    """One value per point of an axis, as the peaks between which a font interpolates. The point at 0 is the default."""
    points = sorted((place(at), value) for at, value in values.items())
    normal = dict(points)[0]
    for index, (peak, value) in enumerate(points):
        if peak == 0:
            continue
        start = points[index - 1][0] if index else peak
        end = points[index + 1][0] if index + 1 < len(points) else peak
        yield (start, peak, end), value - normal


def finish(font, sizes, weight):
    """`weight` is None for a font that has them all."""
    if "fvar" not in font:
        font["fvar"], font["gvar"] = newTable("fvar"), newTable("gvar")
        font["gvar"].version, font["gvar"].reserved, font["gvar"].variations = 1, 0, {}
    em = font["head"].unitsPerEm = round(font["OS/2"].sCapHeight / CAP_HEIGHT)
    os2, hhea = font["OS/2"], font["hhea"]
    hhea.ascent = os2.sTypoAscender = os2.usWinAscent = round(ASCENT * em)
    hhea.descent = os2.sTypoDescender = -round(DESCENT * em)
    os2.usWinDescent, hhea.lineGap, os2.sTypoLineGap = round(DESCENT * em), 0, 0

    size = Axis()
    size.axisTag, size.minValue, size.defaultValue, size.maxValue = "opsz", min(sizes), NORMAL, max(sizes)
    size.axisNameID = font["name"].addMultilingualName({"en": "Optical Size"}, mac=False)
    limits = (size.minValue, size.defaultValue, size.maxValue)
    changes = [({"opsz": support}, value) for support, value in steps(sizes, lambda at: normalizeValue(at, limits))]
    if weight is None:
        axis = font["fvar"].axes[0]
        curve = font["avar"].segments["wght"] if "avar" in font else {-1: -1, 0: 0, 1: 1}
        place = lambda at: piecewiseLinearMap(normalizeValue(at, (axis.minValue, axis.defaultValue, axis.maxValue)), curve)
        changes += [({"wght": support}, value) for support, value in steps(WEIGHTS, place)]
    if "avar" in font:
        font["avar"].segments["opsz"] = {-1: -1, 0: 0, 1: 1}
    font["fvar"].axes.append(size)
    font["fvar"].instances = []
    # Without this table browsers take the widths from "gvar", so they are only in there once.
    if "HVAR" in font:
        del font["HVAR"]
    if "GDEF" in font and getattr(font["GDEF"].table, "VarStore", None):
        regions = font["GDEF"].table.VarStore.VarRegionList
        regions.RegionAxisCount += 1
        for region in regions.Region:
            other = type(region.VarRegionAxis[0])()
            other.StartCoord = other.PeakCoord = other.EndCoord = 0
            region.VarRegionAxis.append(other)

    glyf, hmtx = font["glyf"], font["hmtx"]
    for name in font.getGlyphOrder():
        advance, left = hmtx[name]
        variations = font["gvar"].variations.setdefault(name, [])
        if not advance:
            continue
        hmtx[name] = (advance + round((sizes[NORMAL] + WEIGHTS[weight or 400]) * em / 1000), left)
        glyph = glyf[name]
        points = len(glyph.components) if glyph.isComposite() else len(getattr(glyph, "coordinates", []))
        for axes, value in changes:
            # After its own points a glyph has four more, and the second of those is where the next one starts.
            variations.append(TupleVariation(axes, [None] * points + [(0, 0), (round(value * em / 1000), 0), (0, 0), (0, 0)]))


def save(font, name):
    path = os.path.join(OUT, name)
    font.flavor = "woff2"
    font["head"].modified = font["head"].created
    font.recalcTimestamp = False
    font.save(path)
    print(f"{name}: {os.path.getsize(path) / 1000:.1f} KB")


os.makedirs(OUT, exist_ok=True)
inter = download(INTER)
cut(inter)
inter = instancer.instantiateVariableFont(inter, {"opsz": 14})
widen(inter, "1", 57)
finish(inter, INTER_SIZES, None)
save(inter, "inter.woff2")
for style, weight in [("Regular", 400), ("Medium", 500), ("Semibold", 600), ("Bold", 700)]:
    runde = download(RUNDE.format(style))
    cut(runde)
    with_quadratic_curves(runde)
    for digit in "0123456789":
        widen(runde, digit, 28)
    finish(runde, RUNDE_SIZES, weight)
    save(runde, f"open-runde-{weight}.woff2")
