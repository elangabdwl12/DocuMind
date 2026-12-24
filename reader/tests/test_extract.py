import pytest

from app import extract as extract_module
from app.extract import MAX_CHUNK, UnreadablePdf, extract
from tests.pdfs import HEIGHT, WIDTH, make_pdf, paragraph, rotated

LONG = "The tenant pays the rent on the first day of each month by bank transfer to the landlord"


def texts(pdf: bytes, max_pages=100) -> list[str]:
    return [chunk["text"] for chunk in extract(pdf, max_pages)["chunks"]]


def test_lines_of_one_paragraph_are_joined_and_paragraphs_stay_apart():
    pdf = make_pdf(paragraph(100, LONG, "and keeps the receipt.", LONG) + paragraph(180, LONG, LONG, LONG))
    first, second = texts(pdf)
    assert first == f"{LONG} and keeps the receipt. {LONG}"
    assert second == f"{LONG} {LONG} {LONG}"


def test_heading_joins_the_paragraph_below():
    pdf = make_pdf([(72, 100, 20, "Rent"), *paragraph(140, LONG, LONG)])
    assert texts(pdf) == [f"Rent\n{LONG} {LONG}"]


def test_short_paragraphs_are_told_apart_by_their_spacing():
    spaced = [(72, 100 + i * 28, 11, f"{LONG}, rule {i}.") for i in range(4)]
    assert len(texts(make_pdf([(72, 60, 11, LONG), (72, 75, 11, "and more."), *spaced]))) == 3


def test_position_is_a_fraction_from_the_top_left():
    result = extract(make_pdf([], paragraph(HEIGHT / 2, LONG)), 100)
    [chunk] = result["chunks"]
    assert (result["pageCount"], chunk["page"]) == (2, 2)
    [[left, top, width, height]] = chunk["rects"]
    assert left == pytest.approx(72 / WIDTH, abs=0.01)
    assert top + height == pytest.approx(0.5, abs=0.01)
    assert 0.6 < width < 0.85


def test_position_follows_page_rotation():
    [chunk] = extract(rotated(make_pdf(paragraph(100, LONG)), 90), 100)["chunks"]
    [[left, top, width, height]] = chunk["rects"]
    # Diputar 90 derajat searah jarum jam: baris menjadi tegak di dekat tepi kanan.
    assert left > 0.8 and height > width
    assert top == pytest.approx(72 / WIDTH, abs=0.01)


def test_columns_are_not_mixed():
    left = paragraph(100, *["Left column has its own sentence here."] * 6)
    right = paragraph(100, *["Right column says something else."] * 6, x=330)
    for text in texts(make_pdf(left + right)):
        assert not ("Left" in text and "Right" in text)


def test_long_paragraph_is_split_between_sentences_with_matching_lines():
    pdf = make_pdf(
        paragraph(80, *[f"Sentence number {i} explains one small rule about the office." for i in range(30)])
    )
    chunks = extract(pdf, 100)["chunks"]
    assert len(chunks) > 1
    assert all(len(c["text"]) <= MAX_CHUNK and c["text"].endswith(".") for c in chunks)
    assert sum(len(c["rects"]) for c in chunks) == 30


def test_repeated_header_and_page_number_are_dropped():
    pages = [
        [
            (72, 40, 9, "Office lease"),
            *paragraph(120, f"Clause {i}. {LONG}", LONG),
            (300, 815, 9, f"{i} of 3"),
        ]
        for i in (1, 2, 3)
    ]
    result = texts(make_pdf(*pages))
    assert len(result) == 3
    assert not any("Office lease" in t or "of 3" in t for t in result)


def test_page_without_text_has_no_chunks():
    assert extract(make_pdf([], []), 100) == {"pageCount": 2, "chunks": []}


@pytest.mark.parametrize(
    ("pdf", "code"),
    [
        (b"%PDF-1.7 not really", "damaged"),
        (make_pdf(paragraph(100, LONG), password="secret"), "password"),
        (make_pdf([], [], []), "too_many_pages"),
    ],
)
def test_unreadable_files_have_a_reason(pdf, code):
    with pytest.raises(UnreadablePdf) as error:
        extract(pdf, 2)
    assert error.value.code == code


def test_a_small_file_with_too_much_text_is_refused(monkeypatch):
    monkeypatch.setattr(extract_module, "MAX_LETTERS", 100)
    with pytest.raises(UnreadablePdf) as error:
        extract(make_pdf(paragraph(100, LONG), paragraph(100, LONG)), 100)
    assert error.value.code == "too_much_text"
