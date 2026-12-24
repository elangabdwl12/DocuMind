"""Layanan pembaca PDF. Satu tugas: tautan PDF masuk, potongan teks keluar. Tidak menyimpan apa pun."""

import hmac
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

READ_TIMEOUT = 60  # detik untuk membaca satu PDF
DOWNLOAD_TIMEOUT = 30

app = FastAPI(title="DocuMind reader", docs_url=None, redoc_url=None, openapi_url=None)


class ReadRequest(BaseModel):
    url: str
    maxBytes: int = Field(gt=0)
    maxPages: int = Field(gt=0)


def require_secret(authorization: Annotated[str, Header()] = "") -> None:
    secret = os.environ.get("READER_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503, "READER_SECRET is missing or shorter than 32 characters")
    if not hmac.compare_digest(authorization.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(401, "Wrong secret")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


# def biasa, bukan async: FastAPI memberinya thread sendiri, jadi satu PDF lambat tidak menahan yang lain.
@app.post("/read", dependencies=[Depends(require_secret)])
def read(body: ReadRequest) -> dict:
    result = run_extract(download(body.url, body.maxBytes), body.maxPages)
    if "error" in result:
        raise HTTPException(422, {"code": result["error"]})
    if not result["chunks"]:
        # Jumlah halaman tetap diketahui, jadi ikut dikirim.
        raise HTTPException(422, {"code": "no_text", "pageCount": result["pageCount"]})
    return result


def download(url: str, max_bytes: int) -> bytes:
    """Hanya dari alamat yang dikenal, supaya layanan ini tidak bisa dipakai membuka alamat internal lain."""
    target = urlsplit(url)
    if f"{target.scheme}://{target.netloc}" != os.environ.get("FILE_ORIGIN", "http://localhost:3003"):
        raise HTTPException(400, "File address is not allowed")
    data = bytearray()
    try:
        with httpx.stream("GET", url, timeout=DOWNLOAD_TIMEOUT, trust_env=False) as response:
            response.raise_for_status()
            for part in response.iter_bytes():
                data += part
                if len(data) > max_bytes:
                    raise HTTPException(422, {"code": "too_large"})
    except httpx.HTTPError as error:
        raise HTTPException(502, "Could not download the file") from error
    return bytes(data)


def run_extract(data: bytes, max_pages: int) -> dict:
    # Proses pembaca tidak menerima rahasia layanan ini. Windows butuh SYSTEMROOT untuk menjalankan Python.
    env = {key: os.environ[key] for key in ("SYSTEMROOT", "PATH", "LD_LIBRARY_PATH") if key in os.environ}
    env["PYTHONPATH"] = os.pathsep.join(sys.path)
    try:
        done = subprocess.run(
            [sys.executable, "-m", "app.extract", str(max_pages)],
            input=data,
            capture_output=True,
            timeout=READ_TIMEOUT,
            env=env,
            cwd=Path(__file__).parent.parent,
        )
    except subprocess.TimeoutExpired:
        return {"error": "too_slow"}
    if done.returncode != 0:
        print(done.stderr.decode(errors="replace")[-2000:], file=sys.stderr)
        return {"error": "damaged"}
    return json.loads(done.stdout)
