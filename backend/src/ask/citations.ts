const MARKERS = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
/** Penanda yang belum lengkap di ujung teks, misalnya "[1" atau "[1, ". */
const UNFINISHED = /\[[\d,\s]*$/;

/**
 * Memeriksa penanda sumber selagi jawaban ditulis. Nomor dari Gemini menunjuk ke daftar potongan yang dikirim;
 * di jawaban nomornya diurutkan ulang mulai dari 1. Nomor yang tidak ada di daftar dibuang, jadi setiap
 * nomor yang dilihat pengguna pasti punya sumber.
 */
export class CitationWriter<T> {
  /** Sumber yang benar-benar dikutip. Nomornya = urutan + 1. */
  readonly cited: T[] = [];
  text = '';
  private rest = '';

  constructor(private readonly passages: T[]) {}

  /** Mengembalikan teks yang sudah aman ditampilkan. */
  push(part: string) {
    const all = this.rest + part;
    this.rest = UNFINISHED.exec(all)?.[0] ?? '';
    const ready = all.slice(0, all.length - this.rest.length).replace(MARKERS, (_, numbers: string) =>
      numbers
        .split(',')
        .map((n) => this.renumber(Number(n)))
        .join(''),
    );
    this.text += ready;
    return ready;
  }

  private renumber(number: number) {
    const passage = this.passages[number - 1];
    if (!passage) return '';
    if (!this.cited.includes(passage)) this.cited.push(passage);
    return `[${this.cited.indexOf(passage) + 1}]`;
  }
}

/** Untuk percakapan sebelumnya: nomornya menunjuk ke daftar lama, jadi tidak boleh ikut dikirim. */
export const withoutMarkers = (text: string) => text.replace(MARKERS, '');
