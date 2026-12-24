import subprocess

import httpx
import pytest
from fastapi.testclient import TestClient

from app import main
from tests.pdfs import make_pdf, paragraph

SECRET = "s" * 40
ORIGIN = "http://backend.test"
PDF = make_pdf(paragraph(100, "The rent is due on the first day of each month."))


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("READER_SECRET", SECRET)
    monkeypatch.setenv("FILE_ORIGIN", ORIGIN)
    return TestClient(main.app)


@pytest.fixture
def serve(monkeypatch):
    """Ganti unduhan dengan berkas dari test."""

    def use(data: bytes, status=200):
        transport = httpx.MockTransport(lambda _: httpx.Response(status, content=data))
        monkeypatch.setattr(
            main.httpx,
            "stream",
            lambda method, url, **_: httpx.Client(transport=transport).stream(method, url),
        )

    return use


def ask(client, url=f"{ORIGIN}/file", secret=SECRET, **limits):
    body = {"url": url, "maxBytes": 1_000_000, "maxPages": 10} | limits
    return client.post("/read", json=body, headers={"Authorization": f"Bearer {secret}"})


def test_reads_a_pdf_in_a_separate_process(client, serve):
    serve(PDF)
    response = ask(client)
    assert response.status_code == 200
    assert response.json()["chunks"][0]["text"] == "The rent is due on the first day of each month."


def test_refuses_a_wrong_or_missing_secret(client, monkeypatch):
    assert ask(client, secret="guess").status_code == 401
    monkeypatch.setenv("READER_SECRET", "")
    assert ask(client, secret="").status_code == 503


@pytest.mark.parametrize("url", ["http://169.254.169.254/x", f"{ORIGIN}.evil.test/x", "file:///etc/passwd"])
def test_only_downloads_from_the_known_address(client, url):
    assert ask(client, url=url).status_code == 400


@pytest.mark.parametrize(
    ("data", "limits", "detail"),
    [
        (PDF, {"maxBytes": 100}, {"code": "too_large"}),
        (b"hello", {}, {"code": "damaged"}),
        (make_pdf([]), {}, {"code": "no_text", "pageCount": 1}),
    ],
)
def test_explains_why_a_file_cannot_be_read(client, serve, data, limits, detail):
    serve(data)
    response = ask(client, **limits)
    assert (response.status_code, response.json()["detail"]) == (422, detail)


def test_download_failure_is_not_blamed_on_the_file(client, serve):
    serve(b"", status=404)
    assert ask(client).status_code == 502


def test_stops_a_reading_that_takes_too_long(client, serve, monkeypatch):
    def hang(*_, **__):
        raise subprocess.TimeoutExpired("python", 60)

    serve(PDF)
    monkeypatch.setattr(main.subprocess, "run", hang)
    assert ask(client).json()["detail"] == {"code": "too_slow"}
