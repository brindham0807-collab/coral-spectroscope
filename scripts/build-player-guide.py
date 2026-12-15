#!/usr/bin/env python3
"""
Build the Coral Spectroscope player guide PDF from its Markdown source.

The Markdown in docs/player-guide/PLAYER-GUIDE.md is the single source of
truth; this script lays it out as a designed manual. It is deliberately a
restricted Markdown reader — it understands exactly the constructs the guide
uses, and raises on anything else rather than silently dropping content.

Fonts: Bitstream Vera, which ships inside reportlab, so the PDF has no
system-font dependency and nothing non-redistributable is embedded. Vera has
no arrow glyphs, so arrow characters are rendered as key names instead (see
ARROWS) — the Markdown keeps the real glyphs for reading on GitHub.

Usage:  python scripts/build-player-guide.py
"""

from __future__ import annotations

import os
import re
import sys

import reportlab
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Flowable,
    Frame,
    Image,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "docs", "player-guide", "PLAYER-GUIDE.md")
OUT = os.path.join(ROOT, "docs", "player-guide", "Coral-Spectroscope-Complete-Player-Guide.pdf")

# ---------------------------------------------------------------- palette --
INK          = colors.HexColor("#061322")   # page
INK_SOFT     = colors.HexColor("#0b2238")   # panels
INK_LINE     = colors.HexColor("#1b3b58")
TEXT         = colors.HexColor("#dceefb")
TEXT_DIM     = colors.HexColor("#8fb3cc")
CYAN         = colors.HexColor("#45e6ff")
EMERALD      = colors.HexColor("#4ce36e")
VIOLET       = colors.HexColor("#9b6cff")
AMBER        = colors.HexColor("#ffc24d")
CORAL        = colors.HexColor("#ff6b5e")

BAND_COLOURS = [
    ("Violet", "#9b6cff", "410"), ("Blue", "#4d7cff", "460"),
    ("Cyan", "#45e6ff", "495"),   ("Green", "#4ce36e", "530"),
    ("Yellow", "#ffe34d", "575"), ("Orange", "#ff9c3d", "605"),
    ("Red", "#ff5a52", "660"),
]

PAGE_W, PAGE_H = A4
MARGIN = 20 * mm
CONTENT_W = PAGE_W - 2 * MARGIN

# Vera has no arrows; render them as key names so nothing drops to a blank box.
ARROWS = {
    "←": "Left", "→": "Right", "↑": "Up", "↓": "Down",
    "↶": "Undo", "↷": "Redo",
}

CALLOUTS = {
    "NOTE":    (CYAN,    "NOTE"),
    "TIP":     (EMERALD, "TIP"),
    "WARNING": (AMBER,   "WATCH OUT"),
}


def register_fonts() -> None:
    d = os.path.join(os.path.dirname(reportlab.__file__), "fonts")
    pdfmetrics.registerFont(TTFont("Guide", os.path.join(d, "Vera.ttf")))
    pdfmetrics.registerFont(TTFont("Guide-Bold", os.path.join(d, "VeraBd.ttf")))
    pdfmetrics.registerFont(TTFont("Guide-Italic", os.path.join(d, "VeraIt.ttf")))
    pdfmetrics.registerFont(TTFont("Guide-BoldItalic", os.path.join(d, "VeraBI.ttf")))
    pdfmetrics.registerFontFamily(
        "Guide", normal="Guide", bold="Guide-Bold",
        italic="Guide-Italic", boldItalic="Guide-BoldItalic",
    )


# ------------------------------------------------------------------ styles --
def build_styles() -> dict:
    base = dict(fontName="Guide", textColor=TEXT, leading=14.6, fontSize=9.6)
    return {
        "body": ParagraphStyle("body", spaceAfter=7, **base),
        "lead": ParagraphStyle("lead", fontName="Guide", fontSize=11.2, leading=17,
                               textColor=colors.HexColor("#eaf7ff"), spaceAfter=10),
        "h1": ParagraphStyle("h1", fontName="Guide-Bold", fontSize=21, leading=25,
                             textColor=colors.white, spaceAfter=2),
        "h2": ParagraphStyle("h2", fontName="Guide-Bold", fontSize=13.2, leading=17,
                             textColor=CYAN, spaceBefore=13, spaceAfter=5, keepWithNext=1),
        "h3": ParagraphStyle("h3", fontName="Guide-Bold", fontSize=10.6, leading=14,
                             textColor=colors.HexColor("#b9e8ff"), spaceBefore=9, spaceAfter=3,
                             keepWithNext=1),
        "bullet": ParagraphStyle("bullet", leftIndent=11, bulletIndent=2, spaceAfter=4, **base),
        "caption": ParagraphStyle("caption", fontName="Guide-Italic", fontSize=8.2, leading=11.4,
                                  textColor=TEXT_DIM, spaceBefore=4, spaceAfter=11,
                                  alignment=TA_LEFT),
        "cell": ParagraphStyle("cell", fontName="Guide", fontSize=8.5, leading=11.6,
                               textColor=TEXT),
        "cellhead": ParagraphStyle("cellhead", fontName="Guide-Bold", fontSize=8.3, leading=11,
                                   textColor=colors.HexColor("#06131f")),
        "callout": ParagraphStyle("callout", fontName="Guide", fontSize=9.2, leading=14,
                                  textColor=colors.HexColor("#eaf7ff")),
        "calloutlabel": ParagraphStyle("calloutlabel", fontName="Guide-Bold", fontSize=7.4,
                                       leading=10, textColor=TEXT),
        "cover_title": ParagraphStyle("ct", fontName="Guide-Bold", fontSize=38, leading=42,
                                      textColor=colors.white, alignment=TA_CENTER),
        "cover_sub": ParagraphStyle("cs", fontName="Guide", fontSize=14, leading=20,
                                    textColor=CYAN, alignment=TA_CENTER),
        "cover_note": ParagraphStyle("cn", fontName="Guide", fontSize=9, leading=14,
                                     textColor=TEXT_DIM, alignment=TA_CENTER),
        "toch1": ParagraphStyle("toch1", fontName="Guide-Bold", fontSize=10.4, leading=20,
                                textColor=TEXT),
        "toch2": ParagraphStyle("toch2", fontName="Guide", fontSize=9, leading=15,
                                textColor=TEXT_DIM, leftIndent=14),
    }


# --------------------------------------------------------------- flowables --
class SpectrumBar(Flowable):
    """The seven-band spectrum, labelled."""

    def __init__(self, width: float, height: float = 58):
        super().__init__()
        self.width, self.height = width, height

    def draw(self):
        c = self.canv
        n = len(BAND_COLOURS)
        gap = 4
        w = (self.width - gap * (n - 1)) / n
        bar_h = self.height - 20
        for i, (name, hexc, nm) in enumerate(BAND_COLOURS):
            x = i * (w + gap)
            c.setFillColor(colors.HexColor(hexc))
            c.roundRect(x, 20, w, bar_h, 3, stroke=0, fill=1)
            c.setFillColor(colors.HexColor("#06131f"))
            c.setFont("Guide-Bold", 7.4)
            c.drawCentredString(x + w / 2, 20 + bar_h / 2 - 2.6, name.upper())
            c.setFillColor(TEXT_DIM)
            c.setFont("Guide", 7)
            c.drawCentredString(x + w / 2, 11, f"{nm} nm")
        c.setFillColor(TEXT_DIM)
        c.setFont("Guide-Italic", 7)
        c.drawString(0, 0, "White light carries all seven at once. A prism fans them across 34 degrees.")


class TideTimeline(Flowable):
    """One tide cycle, drawn to the real phase durations of the Upper Gate."""

    PHASES = [("Open", 7.0, "#1d7d5a"), ("Warning", 2.5, "#c8922e"),
              ("Closing", 1.6, "#c2603a"), ("Blocked", 6.0, "#a33b44"),
              ("Receding", 2.2, "#2f6f86")]

    def __init__(self, width: float, height: float = 58):
        super().__init__()
        self.width, self.height = width, height

    def draw(self):
        c = self.canv
        total = sum(p[1] for p in self.PHASES)
        x = 0.0
        bar_y, bar_h = 24, 20
        for name, dur, hexc in self.PHASES:
            w = self.width * dur / total
            c.setFillColor(colors.HexColor(hexc))
            c.rect(x, bar_y, w, bar_h, stroke=0, fill=1)
            c.setFillColor(colors.white)
            c.setFont("Guide-Bold", 6.8)
            if w > 34:
                c.drawCentredString(x + w / 2, bar_y + bar_h / 2 - 2.4, name.upper())
            c.setFillColor(TEXT_DIM)
            c.setFont("Guide", 6.6)
            c.drawCentredString(x + w / 2, bar_y - 9, f"{dur:g}s")
            x += w
        # where light actually stops: 0.61s into closing
        stop_at = (7.0 + 2.5 + 0.61) / total * self.width
        c.setStrokeColor(CORAL)
        c.setLineWidth(1.4)
        c.line(stop_at, bar_y - 3, stop_at, bar_y + bar_h + 7)
        c.setFillColor(CORAL)
        c.setFont("Guide-Bold", 6.8)
        c.drawString(min(stop_at + 3, self.width - 96), bar_y + bar_h + 9, "LIGHT STOPS HERE")
        c.setFillColor(TEXT_DIM)
        c.setFont("Guide-Italic", 7)
        c.drawString(0, 4, "Upper Gate, one 19.3-second cycle. Amber warning begins 3.1s before the beam dies.")


class Rule(Flowable):
    def __init__(self, width, colour=INK_LINE, thickness=0.7, space=0):
        super().__init__()
        self.width, self.colour, self.thickness = width, colour, thickness
        self.height = space + thickness

    def draw(self):
        self.canv.setStrokeColor(self.colour)
        self.canv.setLineWidth(self.thickness)
        self.canv.line(0, 0, self.width, 0)


class Callout(Flowable):
    """A tinted panel with a coloured spine; measured so nothing is clipped."""

    def __init__(self, kind, paras, width, styles):
        super().__init__()
        self.colour, self.label = CALLOUTS[kind]
        self.paras = paras
        self.width = width
        self.styles = styles
        self.pad = 9
        self.inner_w = width - self.pad * 2 - 4
        self._laid = []
        self.height = 0

    def wrap(self, availWidth, availHeight):
        self.width = availWidth
        self.inner_w = availWidth - self.pad * 2 - 4
        total = self.pad + 12  # label row
        self._laid = []
        for p in self.paras:
            w, h = p.wrap(self.inner_w, availHeight)
            self._laid.append((p, h))
            total += h + 5
        self.height = total + self.pad - 5
        return availWidth, self.height

    def draw(self):
        c = self.canv
        c.setFillColor(INK_SOFT)
        c.roundRect(0, 0, self.width, self.height, 4, stroke=0, fill=1)
        c.setFillColor(self.colour)
        c.roundRect(0, 0, 3.2, self.height, 1.6, stroke=0, fill=1)
        y = self.height - self.pad - 7
        c.setFillColor(self.colour)
        c.setFont("Guide-Bold", 7.4)
        c.drawString(self.pad + 4, y, self.label)
        y -= 7
        for p, h in self._laid:
            y -= h
            p.drawOn(c, self.pad + 4, y)
            y -= 5


# ------------------------------------------------------------ md -> inline --
def inline(text: str) -> str:
    """Markdown inline spans to reportlab mini-HTML."""
    for a, word in ARROWS.items():
        text = text.replace(a, word)
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"(?<!\*)\*([^*]+?)\*(?!\*)", r"<i>\1</i>", text)
    text = re.sub(
        r"`([^`]+?)`",
        r'<font face="Guide-Bold" color="#9fe9ff">\1</font>',
        text,
    )
    return text


def para(text, styles, key="body"):
    return Paragraph(inline(text), styles[key])


# ----------------------------------------------------------------- parsing --
def split_front_matter(src: str):
    meta = {}
    if src.startswith("---"):
        end = src.index("\n---", 3)
        for line in src[3:end].strip().splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        src = src[end + 4:]
    return meta, src.lstrip("\n")


def parse_blocks(src: str):
    """Yield (kind, payload) blocks. Raises on anything unrecognised."""
    lines = src.split("\n")
    i, n = 0, len(lines)
    while i < n:
        line = lines[i]
        s = line.strip()

        if not s:
            i += 1
            continue

        if s == "---":
            yield ("rule", None)
            i += 1
            continue

        m = re.match(r"^(#{1,3})\s+(.*)$", s)
        if m:
            yield (f"h{len(m.group(1))}", m.group(2).strip())
            i += 1
            continue

        m = re.match(r"^\[DIAGRAM:(\w+)\]$", s)
        if m:
            yield ("diagram", m.group(1))
            i += 1
            continue

        m = re.match(r"^!\[(.*?)\]\((.*?)\)$", s)
        if m:
            cap = None
            if i + 1 < n and lines[i + 1].strip().startswith("*Caption:"):
                cap = lines[i + 1].strip().lstrip("*").rstrip("*")
                cap = cap[len("Caption:"):].strip()
                i += 1
            yield ("image", (m.group(2), m.group(1), cap))
            i += 1
            continue

        if s.startswith("> "):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip().lstrip(">").strip())
                i += 1
            kind = "NOTE"
            m = re.match(r"^\[!(\w+)\]$", buf[0]) if buf else None
            if m:
                kind = m.group(1).upper()
                buf = buf[1:]
            paras, cur = [], []
            for b in buf:
                if b:
                    cur.append(b)
                elif cur:
                    paras.append(" ".join(cur))
                    cur = []
            if cur:
                paras.append(" ".join(cur))
            yield ("callout", (kind, paras))
            continue

        if s.startswith("|"):
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                r = lines[i].strip().strip("|")
                if not re.match(r"^[\s|:-]+$", r):
                    rows.append([c.strip() for c in r.split("|")])
                i += 1
            yield ("table", rows)
            continue

        if re.match(r"^[-*]\s+", s):
            items = []
            while i < n and re.match(r"^[-*]\s+", lines[i].strip()):
                items.append(re.sub(r"^[-*]\s+", "", lines[i].strip()))
                i += 1
                while i < n and lines[i].startswith("  ") and lines[i].strip() \
                        and not re.match(r"^[-*]\s+", lines[i].strip()):
                    items[-1] += " " + lines[i].strip()
                    i += 1
            yield ("bullets", items)
            continue

        if re.match(r"^\d+\.\s+", s):
            items = []
            while i < n and re.match(r"^\d+\.\s+", lines[i].strip()):
                items.append(re.sub(r"^\d+\.\s+", "", lines[i].strip()))
                i += 1
                while i < n and lines[i].startswith("   ") and lines[i].strip() \
                        and not re.match(r"^\d+\.\s+", lines[i].strip()):
                    items[-1] += " " + lines[i].strip()
                    i += 1
            yield ("numbers", items)
            continue

        buf = []
        while i < n and lines[i].strip() and not re.match(
            r"^(#{1,3}\s|[-*]\s|\d+\.\s|\||>|!\[|\[DIAGRAM|---$)", lines[i].strip()
        ):
            buf.append(lines[i].strip())
            i += 1
        if buf:
            yield ("para", " ".join(buf))
        else:
            raise SystemExit(f"build-player-guide: cannot parse line {i + 1}: {line!r}")


# ------------------------------------------------------------- doc template --
class GuideDoc(BaseDocTemplate):
    """Tracks headings for the table of contents."""

    def afterFlowable(self, flowable):
        if not isinstance(flowable, Paragraph):
            return
        style = flowable.style.name
        text = flowable.getPlainText()
        if text == "Contents":
            return  # the contents page is not one of its own entries
        if style == "h1":
            self.notify("TOCEntry", (0, text, self.page))
        elif style == "h2":
            self.notify("TOCEntry", (1, text, self.page))


def paint_page(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(INK)
    canvas.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)
    # a quiet spectral hairline down the outer edge
    y = MARGIN
    seg = (PAGE_H - 2 * MARGIN) / len(BAND_COLOURS)
    for _, hexc, _ in BAND_COLOURS:
        canvas.setFillColor(colors.HexColor(hexc))
        canvas.setFillAlpha(0.5)
        canvas.rect(PAGE_W - 5.2 * mm, y, 1.5, seg, stroke=0, fill=1)
        y += seg
    canvas.setFillAlpha(1)
    canvas.setStrokeColor(INK_LINE)
    canvas.setLineWidth(0.6)
    canvas.line(MARGIN, MARGIN - 6 * mm, PAGE_W - MARGIN, MARGIN - 6 * mm)
    canvas.setFont("Guide", 7.4)
    canvas.setFillColor(TEXT_DIM)
    canvas.drawString(MARGIN, MARGIN - 10.5 * mm, "Coral Spectroscope — Complete Player Guide")
    canvas.setFont("Guide-Bold", 8.4)
    canvas.setFillColor(CYAN)
    canvas.drawRightString(PAGE_W - MARGIN, MARGIN - 10.5 * mm, str(canvas.getPageNumber()))
    canvas.restoreState()


def paint_cover(canvas, doc):
    import math

    canvas.saveState()
    canvas.setFillColor(INK)
    canvas.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)

    # Depth: a smooth wash that lightens toward the middle of the page,
    # rather than discrete bands.
    # Overlapping translucent rects double up at their seams and show as
    # hairlines, so the bands are drawn edge to edge with no overlap.
    steps = 160
    band_h = PAGE_H / steps
    for i in range(steps):
        t = i / (steps - 1)
        a = 0.30 * math.sin(t * math.pi) ** 2
        canvas.setFillColor(colors.HexColor("#10405f"))
        canvas.setFillAlpha(a)
        canvas.rect(0, i * band_h, PAGE_W, band_h, stroke=0, fill=1)
    canvas.setFillAlpha(1)

    # The dispersion fan, centred, leaving a prism point.
    cx, cy = PAGE_W / 2, PAGE_H * 0.335
    canvas.saveState()
    canvas.translate(cx, cy)
    for i, (_, hexc, _) in enumerate(BAND_COLOURS):
        ang = math.radians(-17 + i * (34 / 6))
        canvas.setStrokeColor(colors.HexColor(hexc))
        canvas.setStrokeAlpha(0.22)
        canvas.setLineWidth(5.5)
        canvas.line(0, 0, math.cos(ang) * 188, math.sin(ang) * 188)
        canvas.setStrokeAlpha(0.95)
        canvas.setLineWidth(1.5)
        canvas.line(0, 0, math.cos(ang) * 188, math.sin(ang) * 188)
    canvas.setStrokeAlpha(1)
    # incoming white beam
    canvas.setStrokeColor(colors.HexColor("#eafaff"))
    canvas.setLineWidth(1.7)
    canvas.line(-150, 0, -14, 0)
    # the prism itself
    canvas.setStrokeColor(CYAN)
    canvas.setFillColor(colors.HexColor("#0d2c42"))
    canvas.setLineWidth(1.2)
    pth = canvas.beginPath()
    pth.moveTo(0, 17)
    pth.lineTo(13, -9)
    pth.lineTo(-13, -9)
    pth.close()
    canvas.drawPath(pth, stroke=1, fill=1)
    canvas.restoreState()

    # Spectral rule beneath the title block.
    n = len(BAND_COLOURS)
    w = (PAGE_W - 2 * MARGIN) / n
    for i, (_, hexc, _) in enumerate(BAND_COLOURS):
        canvas.setFillColor(colors.HexColor(hexc))
        canvas.rect(MARGIN + i * w, PAGE_H * 0.515, w, 2.6, stroke=0, fill=1)

    canvas.restoreState()


# -------------------------------------------------------------------- build --
def build():
    register_fonts()
    st = build_styles()
    meta, src = split_front_matter(open(SRC, encoding="utf-8").read())

    doc = GuideDoc(
        OUT, pagesize=A4,
        leftMargin=MARGIN, rightMargin=MARGIN,
        topMargin=MARGIN, bottomMargin=MARGIN + 6 * mm,
        title="Coral Spectroscope — Complete Player Guide",
        author="Reena K",
        subject="Player guide and walkthroughs for Coral Spectroscope",
    )
    frame = Frame(MARGIN, MARGIN + 6 * mm, CONTENT_W,
                  PAGE_H - MARGIN * 2 - 6 * mm, id="body",
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates([
        PageTemplate(id="cover", frames=[frame], onPage=paint_cover),
        PageTemplate(id="body", frames=[frame], onPage=paint_page),
    ])

    story = []

    # ---- cover ----
    story.append(Spacer(1, PAGE_H * 0.27))
    story.append(Paragraph(meta.get("title", "Coral Spectroscope"), st["cover_title"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph(meta.get("subtitle", ""), st["cover_sub"]))
    story.append(Spacer(1, PAGE_H * 0.395))
    story.append(Paragraph(meta.get("edition", ""), st["cover_note"]))
    story.append(Spacer(1, 5))
    story.append(Paragraph(
        "Every walkthrough in this guide is verified against the game's own simulation.",
        st["cover_note"]))
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    # ---- contents ----
    story.append(Paragraph("Contents", st["h1"]))
    story.append(Rule(CONTENT_W, CYAN, 1.2, 4))
    story.append(Spacer(1, 12))
    toc = TableOfContents()
    toc.levelStyles = [st["toch1"], st["toch2"]]
    toc.dotsMinLevel = 0
    story.append(toc)
    story.append(PageBreak())

    # ---- body ----
    section_no = 0
    for kind, payload in parse_blocks(src):
        if kind == "h1":
            section_no += 1
            if section_no > 1:
                story.append(PageBreak())
            story.append(Paragraph(f'<font color="#45e6ff">{section_no:02d}</font>', st["h3"]))
            story.append(Paragraph(inline(payload), st["h1"]))
            story.append(Rule(CONTENT_W, CYAN, 1.2, 4))
            story.append(Spacer(1, 11))
        elif kind == "h2":
            story.append(Paragraph(inline(payload), st["h2"]))
        elif kind == "h3":
            story.append(Paragraph(inline(payload), st["h3"]))
        elif kind == "para":
            story.append(para(payload, st))
        elif kind == "rule":
            story.append(Spacer(1, 4))
        elif kind == "bullets":
            for it in payload:
                story.append(Paragraph(inline(it), st["bullet"], bulletText="•"))
            story.append(Spacer(1, 4))
        elif kind == "numbers":
            for idx, it in enumerate(payload, 1):
                story.append(Paragraph(inline(it), st["bullet"], bulletText=f"{idx}."))
            story.append(Spacer(1, 4))
        elif kind == "callout":
            k, paras = payload
            story.append(Spacer(1, 3))
            story.append(Callout(k, [Paragraph(inline(p), st["callout"]) for p in paras],
                                 CONTENT_W, st))
            story.append(Spacer(1, 9))
        elif kind == "table":
            story.append(make_table(payload, st))
        elif kind == "diagram":
            story.append(Spacer(1, 4))
            story.append(SpectrumBar(CONTENT_W) if payload == "spectrum" else TideTimeline(CONTENT_W))
            story.append(Spacer(1, 12))
        elif kind == "image":
            path, alt, cap = payload
            story.append(make_image(path, alt, cap, st))

    doc.multiBuild(story)
    return OUT


def make_table(rows, st):
    head, body = rows[0], rows[1:]
    data = [[Paragraph(inline(c), st["cellhead"]) for c in head]]
    for r in body:
        r = r + [""] * (len(head) - len(r))
        data.append([Paragraph(inline(c), st["cell"]) for c in r[:len(head)]])
    cols = len(head)
    # first column gets more room when the table is a two-column reference
    if cols == 2:
        widths = [CONTENT_W * 0.42, CONTENT_W * 0.58]
    elif cols == 3:
        widths = [CONTENT_W * 0.3, CONTENT_W * 0.36, CONTENT_W * 0.34]
    elif cols >= 6:
        # A wide reference table: the row label needs more room than the
        # data columns, or long words wrap mid-word.
        label = CONTENT_W * 0.17
        rest = (CONTENT_W - label) / (cols - 1)
        widths = [label] + [rest] * (cols - 1)
    else:
        widths = [CONTENT_W / cols] * cols
    t = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), CYAN),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#06131f")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 0), (-1, -2), 0.4, INK_LINE),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [INK_SOFT, colors.HexColor("#081a2c")]),
    ]
    t.setStyle(TableStyle(style))
    return KeepTogether([t, Spacer(1, 11)]) if len(data) <= 9 else t


def make_image(path, alt, cap, st):
    full = os.path.normpath(os.path.join(os.path.dirname(SRC), path))
    if not os.path.exists(full):
        raise SystemExit(f"build-player-guide: missing image {full}")
    w = CONTENT_W
    h = w * 450 / 800  # every screenshot is 16:9 at 800x450
    parts = [Image(full, width=w, height=h)]
    if cap:
        parts.append(Paragraph(inline(cap), st["caption"]))
    else:
        parts.append(Spacer(1, 10))
    return KeepTogether(parts)


if __name__ == "__main__":
    out = build()
    size = os.path.getsize(out)
    print(f"built {os.path.relpath(out, ROOT)}  ({size / 1024:.0f} kB)")
