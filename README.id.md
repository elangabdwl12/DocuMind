# DocuMind

Tanyakan isi dokumenmu, lalu lihat halaman asal setiap jawabannya.

**[Coba demo online](https://documind-elangabdwl12.vercel.app)**: pilih akun demo di halaman masuk, tanpa perlu mendaftar.

🇬🇧 Versi lengkap dalam bahasa Inggris: [README.md](README.md)

![Dashboard](docs/screenshots/dashboard.jpg)

DocuMind adalah ruang kerja untuk berkas PDF. Unggah kontrak, kebijakan, atau laporan, lalu cari isinya, ringkas, dan tanyakan dalam bahasa Indonesia atau Inggris. Setiap nomor di jawaban membuka halaman aslinya dengan kalimat yang disorot, jadi jawaban AI bisa diperiksa, bukan hanya dipercaya.

## Fitur

- **Unggah** beberapa PDF sekaligus, dengan status dan alasan jika gagal
- **Ruang baca:** PDF asli di samping ringkasan, percakapan, dan teksnya
- **Pencarian** berdasarkan kata yang sama dan makna yang mirip
- **Tanya jawab** untuk satu dokumen atau seluruh workspace, dengan sumber yang bisa diklik
- **Ringkasan** beserta fakta penting dan halaman asalnya
- **Dashboard:** pertanyaan per hari, bagian jawaban yang punya sumber, dan dokumen yang paling sering dirujuk
- **Tim:** beberapa workspace, tautan undangan, dan peran Owner, Admin, serta Member

![Sumber jawaban disorot di PDF](docs/screenshots/source.jpg)

## Cara kerjanya

```mermaid
flowchart LR
    B[Browser<br/>React] --> A[API<br/>NestJS]
    A --> D[(PostgreSQL<br/>pgvector, pg_trgm)]
    A --> F[Berkas PDF]
    A --> P[Pembaca PDF<br/>Python, FastAPI]
    A --> G[Gemini]
```

1. **PDF diunggah.** Layanan Python mengambil teks beserta posisinya, lalu memotongnya menjadi bagian pendek.
2. **Gemini mengubah tiap potongan menjadi 768 angka** yang mewakili maknanya. Angka itu disimpan di PostgreSQL.
3. **Saat ada pertanyaan,** DocuMind mencari potongan yang paling dekat, lalu meminta Gemini menjawab hanya dari potongan itu.
4. **Nomor sumber diperiksa oleh kode.** Nomor yang tidak pernah dikirim akan dibuang.

Pola ini disebut RAG (_retrieval-augmented generation_): cari dulu, baru jawab.

## Ketepatan jawaban

DocuMind diuji dengan 56 pertanyaan yang kuncinya ditulis dari dokumen lebih dulu. Dengan `gemini-3.5-flash-lite`, 53 lolos semua pemeriksaan, dan 9 dari 9 pertanyaan tanpa jawaban dijawab jujur. Ini satu kali pengukuran pada dokumen contoh, jadi bukan jaminan untuk dokumen lain. Rincian dan kegagalannya ada di [README.md](README.md#results).

## Menjalankan dan menguji

Langkah pemasangan, keamanan, keputusan desain, batasan, dan cara deploy dijelaskan di [README.md](README.md#run-it-locally).

## Lisensi

[MIT](LICENSE)
