"""Mengambil teks PDF beserta posisinya. PDF masuk, halaman dan potongan teks keluar.

Dijalankan sebagai proses terpisah: python -m app.extract <batas halaman> < berkas.pdf
PDF dari pengguna tidak tepercaya. Jika sebuah berkas membuat PDFium macet atau berhenti mendadak,
hanya proses kecil ini yang ikut mati, bukan layanannya.
"""

import json
import re
import sys
from collections import Counter
from dataclasses import dataclass
from itertools import pairwise
from statistics import quantiles

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_c

# Potongan cukup panjang untuk punya konteks, cukup pendek untuk ditunjuk sebagai sumber jawaban.
MIN_CHUNK = 160
MAX_CHUNK = 700
# Halaman hasil pindaian kadang punya beberapa huruf (misalnya cap digital), jadi batasnya bukan nol.
MIN_LETTERS = 20
# Buku tebal pun di bawah ini. PDF kecil bisa memuat teks raksasa karena isinya dikompres.
MAX_LETTERS = 1_000_000
MAX_MEMORY = 1024**3

# Posisi disimpan sebagai pecahan ukuran halaman (0 sampai 1), jadi tetap cocok di tingkat zoom apa pun.
GRID = 10_000
# Kepala dan kaki halaman dicari di sepersepuluh bagian atas dan bawah.
MARGIN = 0.1

SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


class UnreadablePdf(Exception):
    """Alasan yang dikenali kenapa PDF tidak bisa dibaca."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Line:
    text: str
    left: float
    top: float
    right: float
    bottom: float
    size: float  # tinggi huruf menurut font, jadi sama untuk baris dengan atau tanpa huruf besar

    def rect(self) -> list[float]:
        return [round(v, 4) for v in (self.left, self.top, self.right - self.left, self.bottom - self.top)]


@dataclass
class Piece:
    """Sebagian teks beserta baris tempatnya berada."""

    text: str
    lines: list[Line]


def read_lines(page: pdfium.PdfPage, textpage: pdfium.PdfTextPage) -> list[Line]:
    """Baris teks menurut urutan di PDF, dengan posisi dihitung dari kiri atas halaman."""
    count = pdfium_c.FPDFText_CountChars(textpage)
    lines: list[Line] = []
    start = 0
    for i in range(count + 1):
        if i < count and pdfium_c.FPDFText_GetUnicode(textpage, i) not in (10, 13):
            continue
        if i > start and (line := read_line(page, textpage, start, i)):
            lines.append(line)
        start = i + 1
    return lines


def read_line(page: pdfium.PdfPage, textpage: pdfium.PdfTextPage, start: int, end: int) -> Line | None:
    text = "".join(map(readable, (pdfium_c.FPDFText_GetUnicode(textpage, i) for i in range(start, end))))
    text = re.sub(r"[ \t]+", " ", text).strip()
    boxes = [
        to_page_fraction(page, textpage.get_rect(i)) for i in range(textpage.count_rects(start, end - start))
    ]
    if not text or not boxes:
        return None
    letter = to_page_fraction(page, textpage.get_charbox(start, loose=True))
    return Line(
        text,
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
        letter[3] - letter[1],
    )


def readable(code: int) -> str:
    if code == 2:  # tanda PDFium untuk kata yang dipotong di akhir baris
        return "\u00ad"
    # Karakter kendali tidak bisa disimpan PostgreSQL, dan setengah pasangan surrogate bukan UTF-8 yang sah.
    if code < 32 or 0xD800 <= code <= 0xDFFF or code in (0xFFFE, 0xFFFF):
        return " "
    return chr(code)


def to_page_fraction(page: pdfium.PdfPage, rect: tuple[float, float, float, float]):
    """PDFium menghitung dari kiri bawah. Halaman yang diputar atau dipotong ikut diperhitungkan."""
    left, bottom, right, top = rect
    corners = []
    for x, y in ((left, bottom), (right, top)):
        dx, dy = pdfium_c.c_int(), pdfium_c.c_int()
        pdfium_c.FPDF_PageToDevice(page, 0, 0, GRID, GRID, 0, x, y, dx, dy)
        corners.append((min(max(dx.value / GRID, 0), 1), min(max(dy.value / GRID, 0), 1)))
    (x1, y1), (x2, y2) = corners
    return min(x1, x2), min(y1, y2), max(x1, x2), max(y1, y2)


def join_lines(lines: list[Line]) -> str:
    text = ""
    for line in lines:
        if text.endswith("\u00ad"):
            text = text[:-1] + line.text
        elif text:
            text += " " + line.text
        else:
            text = line.text
    return text.replace("\u00ad", "")


def drop_running_lines(pages: list[list[Line]]) -> list[list[Line]]:
    """Buang judul berulang dan nomor halaman, yaitu baris tepi yang muncul di lebih dari separuh halaman."""
    if len(pages) < 3:
        return pages

    def key(line: Line) -> tuple[bool, str] | None:
        at_top, at_bottom = line.bottom < MARGIN, line.top > 1 - MARGIN
        return (at_top, re.sub(r"\d+", "#", line.text)) if at_top or at_bottom else None

    seen = Counter(k for lines in pages for k in {key(line) for line in lines} if k)
    return [[line for line in lines if seen[key(line)] <= len(pages) / 2] for lines in pages]


def split_paragraphs(lines: list[Line]) -> list[Piece]:
    """Paragraf baru dimulai saat jaraknya melebar, ukuran hurufnya berubah, atau pindah kolom."""
    if not lines:
        return []
    # Satuannya ukuran huruf. Jarak terkecil yang umum adalah jarak antarbaris di dalam paragraf.
    steps = [
        (after.bottom - before.bottom) / before.size
        for before, after in pairwise(lines)
        if before.size and after.bottom > before.bottom
    ]
    inside = quantiles(steps, n=10)[0] if len(steps) > 1 else 1
    groups = [[lines[0]]]
    for before, line in pairwise(lines):
        step = line.bottom - before.bottom
        new_column = step < -before.size
        new_size = abs(line.size - before.size) > 0.2 * max(line.size, before.size)
        if new_column or new_size or step > before.size * min(1.3 * max(inside, 1), 2):
            groups.append([])
        groups[-1].append(line)
    return [Piece(join_lines(group), group) for group in groups]


def split_long(piece: Piece) -> list[Piece]:
    """Paragraf panjang dipotong antarkalimat. Kalimat yang melebihi batas dipotong antarkata."""
    if len(piece.text) <= MAX_CHUNK:
        return [piece]
    parts = [""]
    for sentence in SENTENCE_END.split(piece.text):
        words = [sentence] if len(sentence) <= MAX_CHUNK else sentence.split(" ")
        for word in words:
            if parts[-1] and len(parts[-1]) + len(word) + 1 > MAX_CHUNK:
                parts.append("")
            parts[-1] = f"{parts[-1]} {word}".strip()

    # Cocokkan lagi tiap bagian dengan barisnya, menurut jumlah huruf yang sudah lewat.
    letters = [len(re.sub(r"[\s\u00ad]", "", line.text)) for line in piece.lines]
    pieces, position = [], 0
    for part in parts:
        size = len(re.sub(r"\s", "", part))
        covered, inside = 0, []
        for line, length in zip(piece.lines, letters, strict=True):
            if covered < position + size and covered + length > position:
                inside.append(line)
            covered += length
        pieces.append(Piece(part, inside))
        position += size
    return pieces


def build_chunks(paragraphs: list[Piece]) -> list[Piece]:
    """Gabungkan paragraf pendek (judul, butir daftar) sampai cukup panjang, tanpa melewati batas halaman."""
    chunks: list[Piece] = []
    for paragraph in paragraphs:
        for piece in split_long(paragraph):
            last = chunks[-1] if chunks else None
            if last and len(last.text) < MIN_CHUNK and len(last.text) + len(piece.text) < MAX_CHUNK:
                last.text += "\n" + piece.text
                last.lines += piece.lines
            else:
                chunks.append(Piece(piece.text, list(piece.lines)))
    return chunks


def extract(data: bytes, max_pages: int) -> dict:
    try:
        pdf = pdfium.PdfDocument(data)
    except pdfium.PdfiumError as error:
        locked = getattr(error, "err_code", None) == pdfium_c.FPDF_ERR_PASSWORD
        raise UnreadablePdf("password" if locked else "damaged") from error

    page_count = len(pdf)
    if page_count == 0:
        raise UnreadablePdf("damaged")
    if page_count > max_pages:
        raise UnreadablePdf("too_many_pages")

    pages = []
    letters = 0
    for index in range(page_count):
        try:
            page = pdf[index]
        except pdfium.PdfiumError as error:
            raise UnreadablePdf("damaged") from error
        textpage = page.get_textpage()
        letters += pdfium_c.FPDFText_CountChars(textpage)
        if letters > MAX_LETTERS:
            raise UnreadablePdf("too_much_text")
        pages.append(read_lines(page, textpage))
        textpage.close()
        page.close()

    chunks = [
        {"page": number, "text": chunk.text, "rects": [line.rect() for line in chunk.lines]}
        for number, lines in enumerate(drop_running_lines(pages), start=1)
        for chunk in build_chunks(split_paragraphs(lines))
    ]
    has_text = sum(ch.isalnum() for chunk in chunks for ch in chunk["text"]) >= MIN_LETTERS
    return {"pageCount": page_count, "chunks": chunks if has_text else []}


def limit_memory() -> None:
    try:
        import resource
    except ImportError:  # Windows, yang hanya dipakai saat development
        return
    resource.setrlimit(resource.RLIMIT_AS, (MAX_MEMORY, MAX_MEMORY))


def main() -> None:
    limit_memory()
    try:
        result = extract(sys.stdin.buffer.read(), int(sys.argv[1]))
    except UnreadablePdf as error:
        result = {"error": error.code}
    sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False).encode())


if __name__ == "__main__":
    main()
