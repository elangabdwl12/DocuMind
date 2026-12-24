# /// script
# requires-python = ">=3.12"
# dependencies = ["reportlab==5.2.0", "fonttools[woff]", "pillow", "pypdfium2==5.16.0"]
# ///
"""Membuat PDF contoh dan hasil bacaannya untuk workspace demo.

Jalankan dari folder reader: uv run scripts/build_demo.py
Hasilnya disimpan di backend/demo, jadi data demo bisa diisi tanpa layanan pembaca PDF.
Butuh npm install di frontend, karena huruf Source Serif diambil dari sana.
"""

import io
import json
import sys
from pathlib import Path

import pypdfium2 as pdfium
from fontTools.ttLib import TTFont as SourceFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import ImageFilter
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import BaseDocTemplate, Frame, PageBreak, PageTemplate, Paragraph, Spacer, Table

READER = Path(__file__).parent.parent
sys.path.insert(0, str(READER))
from app.extract import extract  # noqa: E402

OUT = READER.parent / "backend" / "demo"
FONTS = READER.parent / "frontend/node_modules/@fontsource-variable/source-serif-4/files"
INK, SOFT_INK, RULE = HexColor("#1B161D"), HexColor("#6B636F"), HexColor("#D9D3DD")

BODY = ParagraphStyle("body", fontName="Serif", fontSize=11.5, leading=17.5, textColor=INK, spaceAfter=11)
HEADING = ParagraphStyle(
    "heading", fontName="Serif-Bold", fontSize=19, leading=24, textColor=INK, spaceAfter=16
)


def register_fonts() -> None:
    source = FONTS / "source-serif-4-latin-wght-normal.woff2"
    for name, weight in (("Serif", 400), ("Serif-Bold", 600)):
        font = instantiateVariableFont(SourceFont(source), {"wght": weight})
        font.flavor = None
        data = io.BytesIO()
        font.save(data)
        data.seek(0)
        pdfmetrics.registerFont(TTFont(name, data))


def story(text: str) -> list:
    """Format berkas teks: "# " memulai halaman baru, "| " baris tabel, baris lain satu paragraf."""
    items, rows = [], []

    def flush_table() -> None:
        if rows:
            style = [
                ("FONT", (0, 0), (-1, -1), "Serif", 11),
                ("FONT", (0, 0), (-1, 0), "Serif-Bold", 11),
                ("TEXTCOLOR", (0, 0), (-1, -1), INK),
                ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                ("LINEBELOW", (0, 0), (-1, -1), 0.6, RULE),
                ("LEFTPADDING", (0, 0), (0, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
            items.extend(
                [Table(list(rows), colWidths=[200, 110, 110], style=style, hAlign="LEFT"), Spacer(1, 16)]
            )
            rows.clear()

    for line in text.splitlines():
        if line.startswith("| "):
            rows.append([cell.strip() for cell in line[2:].split("|")])
            continue
        flush_table()
        if line.startswith("# "):
            items += [PageBreak()] * bool(items) + [Paragraph(line[2:], HEADING)]
        elif line:
            items.append(Paragraph(line, BODY))
    flush_table()
    return items


def build_pdf(title: str, text: str) -> bytes:
    data = io.BytesIO()

    def decorate(canvas: Canvas, doc) -> None:
        canvas.setFont("Serif", 9)
        canvas.setFillColor(SOFT_INK)
        canvas.drawString(72, A4[1] - 48, title)
        canvas.drawCentredString(A4[0] / 2, 40, str(doc.page))

    # invariant: isi berkas sama setiap kali dibuat, jadi tidak muncul sebagai perubahan di Git.
    doc = BaseDocTemplate(data, pagesize=A4, title=title, author="Harbor Studio", invariant=1)
    frame = Frame(72, 64, A4[0] - 144, A4[1] - 64 - 78, 0, 0, 0, 0)
    doc.addPageTemplates(PageTemplate(frames=[frame], onPage=decorate))
    doc.build(story(text))
    return data.getvalue()


INVOICE = """# Invoice 2026-0918
Brightline Print Supplies
Bill to: Harbor Studio, 14 Quay Street
Date: 18 September 2026
| Item | Quantity | Amount
| Poster paper A1 | 40 | $212.00
| Ink set | 3 | $147.00
| Delivery | 1 | $18.00
| Total | | $377.00
Please pay within 14 days."""


def as_scan(pdf: bytes) -> bytes:
    """Ubah halaman menjadi foto miring, seperti hasil pemindai, supaya tidak ada teks di dalamnya."""
    data = io.BytesIO()
    canvas = Canvas(data, pagesize=A4, invariant=1)
    canvas.setTitle("Supplier invoice scan")
    for page in pdfium.PdfDocument(pdf):
        image = page.render(scale=1.6).to_pil().convert("L")
        image = image.rotate(1.1, fillcolor=235, resample=3).filter(ImageFilter.GaussianBlur(0.7))
        jpeg = io.BytesIO()
        image.save(jpeg, "JPEG", quality=62)
        canvas.drawImage(ImageReader(jpeg), 0, 0, *A4)
        canvas.showPage()
    canvas.save()
    return data.getvalue()


def main() -> None:
    register_fonts()
    OUT.mkdir(exist_ok=True)
    texts = sorted((READER / "scripts" / "demo").glob("*.txt"))
    pdfs = {}
    for path in texts:
        title = path.stem.replace("-", " ").capitalize()
        pdfs[path.stem] = build_pdf(title, path.read_text(encoding="utf-8"))
    pdfs["supplier-invoice-scan"] = as_scan(build_pdf("Brightline Print Supplies", INVOICE))

    contents = {}
    for name, data in pdfs.items():
        (OUT / f"{name}.pdf").write_bytes(data)
        contents[name] = extract(data, max_pages=100)
        print(f"{name}: {contents[name]['pageCount']} halaman, {len(contents[name]['chunks'])} potongan")
    (OUT / "contents.json").write_text(
        json.dumps(contents, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
