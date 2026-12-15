#!/usr/bin/env python3
"""
Verify the built player guide PDF.

Checks the things a reader would notice: that it opens, that every page has
content, that nothing is clipped by the page edge, that the contents page
points at the right pages, that every screenshot made it in, and that the
fonts are either embedded or guaranteed-present standard fonts.

Exits non-zero on any failure, so it can gate a release.

Usage:  python scripts/verify-player-guide.py
"""

from __future__ import annotations

import os
import re
import sys

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = os.path.join(ROOT, "docs", "player-guide", "Coral-Spectroscope-Complete-Player-Guide.pdf")
MD = os.path.join(ROOT, "docs", "player-guide", "PLAYER-GUIDE.md")

BASE14 = {
    "Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique",
    "Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique",
    "Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic",
    "Symbol", "ZapfDingbats",
}

failures: list[str] = []
notes: list[str] = []


def check(ok: bool, label: str, detail: str = "") -> None:
    if ok:
        print(f"  PASS  {label}")
    else:
        print(f"  FAIL  {label}" + (f" — {detail}" if detail else ""))
        failures.append(label)


def main() -> int:
    print("Player guide PDF verification\n")

    if not os.path.exists(PDF):
        print(f"  FAIL  PDF exists at {PDF}")
        return 1
    check(True, "PDF exists")

    doc = pymupdf.open(PDF)
    check(doc.page_count > 0, "PDF opens and reports pages")
    print(f"        {doc.page_count} pages, {os.path.getsize(PDF) / 1024:.0f} kB")

    # ---- every page renders and carries content -------------------------
    blank = []
    clipped = []
    for i, page in enumerate(doc, 1):
        page.get_pixmap(dpi=36)  # raises if the page cannot render
        text = page.get_text().strip()
        images = page.get_images()
        drawings = page.get_drawings()
        if not text and not images and len(drawings) < 3:
            blank.append(i)
        # text straying outside the printable area
        rect = page.rect
        bleed = pymupdf.Rect(rect.x0 + 6, rect.y0 + 6, rect.x1 - 6, rect.y1 - 6)
        for block in page.get_text("blocks"):
            bx = pymupdf.Rect(block[:4])
            if not bleed.contains(bx) and block[4].strip():
                clipped.append((i, block[4].strip()[:40]))
    check(not blank, "no blank pages", f"blank: {blank}")
    check(not clipped, "no text clipped by the page edge", f"{clipped[:3]}")

    # ---- fonts -----------------------------------------------------------
    used, unembedded = set(), set()
    for page in doc:
        for f in page.get_fonts(full=True):
            xref, ext, _type, basefont = f[0], f[1], f[2], f[3]
            name = re.sub(r"^[A-Z]{6}\+", "", basefont)
            used.add(name)
            if ext == "n/a" and name not in BASE14:
                unembedded.add(name)
    check(not unembedded, "every font is embedded or a standard PDF font", str(unembedded))
    print(f"        fonts: {', '.join(sorted(used))}")

    # ---- screenshots ------------------------------------------------------
    md = open(MD, encoding="utf-8").read()
    want_images = re.findall(r"^!\[.*?\]\((.*?)\)$", md, re.M)
    got_images = sum(len(p.get_images()) for p in doc)
    check(got_images >= len(want_images),
          f"all {len(want_images)} screenshots are present",
          f"found {got_images}")
    missing_files = [p for p in want_images
                     if not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(MD), p)))]
    check(not missing_files, "every referenced screenshot file exists", str(missing_files))

    # ---- headings and contents -------------------------------------------
    headings = re.findall(r"^#\s+(.+)$", md, re.M)
    page_text = [p.get_text() for p in doc]
    all_text = "\n".join(page_text)
    missing_headings = [h for h in headings if h.split("—")[0].strip()[:28] not in all_text]
    check(not missing_headings, f"all {len(headings)} sections appear in the PDF",
          str(missing_headings))

    # Contents: read it by geometry rather than extraction order — group the
    # words into visual lines, then take the leftmost text and the rightmost
    # number on each. That is what a reader actually sees on the page.
    toc_pages = [i for i, t in enumerate(page_text) if "Contents" in t[:60]]
    check(bool(toc_pages), "a contents page exists")
    entries = {}
    if toc_pages:
        first = toc_pages[0]
        for idx in range(first, doc.page_count):
            words = doc[idx].get_text("words")
            lines_by_y = {}
            for w in words:
                lines_by_y.setdefault(round(w[1] / 3), []).append(w)
            found_here = 0
            for _, ws in sorted(lines_by_y.items()):
                ws.sort(key=lambda w: w[0])
                parts = [w[4] for w in ws if w[4] != "."]
                if len(parts) < 2 or not parts[-1].isdigit():
                    continue
                title = " ".join(parts[:-1]).strip()
                if not title or title.startswith("Coral Spectroscope"):
                    continue
                entries.setdefault(title, int(parts[-1]))
                found_here += 1
            if found_here == 0 and idx > first:
                break
        check(len(entries) >= len(headings),
              f"contents lists at least the {len(headings)} sections",
              f"found {len(entries)}")
        check("Contents" not in entries, "the contents page does not list itself")
        bad = []
        for h in headings:
            target = entries.get(h)
            if target is None:
                bad.append((h, "not listed"))
            elif not (1 <= target <= doc.page_count):
                bad.append((h, f"page {target} out of range"))
            elif h.split("—")[0].strip()[:26] not in page_text[target - 1]:
                bad.append((h, f"page {target} does not contain it"))
        check(not bad, "every contents entry points at the right page", str(bad))

    # ---- page numbering ---------------------------------------------------
    numbered = 0
    for i, t in enumerate(page_text, 1):
        if re.search(rf"^{i}$", t, re.M):
            numbered += 1
    check(numbered >= doc.page_count - 2,
          "body pages carry their own page number",
          f"{numbered}/{doc.page_count}")

    # ---- the walkthrough numbers the guide publishes ----------------------
    for must in ["26 adjustments", "54 adjustments", "95 units", "224 units", "335 units"]:
        check(must in all_text, f'guide states "{must}"')

    doc.close()

    print()
    if failures:
        print(f"{len(failures)} check(s) FAILED")
        return 1
    print("All checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
