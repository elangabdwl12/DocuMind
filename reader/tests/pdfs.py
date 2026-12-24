"""PDF kecil untuk test, dibuat langsung agar isinya terlihat di test yang memakainya."""

import io

import pypdfium2 as pdfium
from reportlab.lib.pagesizes import A4
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.pdfgen.canvas import Canvas

WIDTH, HEIGHT = A4


def make_pdf(*pages, password=None) -> bytes:
    """Tiap halaman adalah daftar (x, y dari atas, ukuran huruf, teks)."""
    data = io.BytesIO()
    encrypt = StandardEncryption(password) if password else None
    canvas = Canvas(data, pagesize=A4, encrypt=encrypt)
    for lines in pages:
        for x, y, size, text in lines:
            canvas.setFont("Helvetica", size)
            canvas.drawString(x, HEIGHT - y, text)
        canvas.showPage()
    canvas.save()
    return data.getvalue()


def paragraph(y: float, *texts: str, x=72, size=11, leading=15):
    return [(x, y + i * leading, size, text) for i, text in enumerate(texts)]


def rotated(pdf: bytes, degrees: int) -> bytes:
    document = pdfium.PdfDocument(pdf)
    for page in document:
        page.set_rotation(degrees)
    data = io.BytesIO()
    document.save(data)
    return data.getvalue()
