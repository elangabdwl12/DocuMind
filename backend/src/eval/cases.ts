import type { Lang } from '../ask/prompts.js';

export const DOCUMENTS = {
  lease: 'Office lease agreement',
  handbook: 'Employee handbook 2026',
  client: 'Master services agreement',
  insurance: 'Business insurance policy',
  starter: 'New starter guide',
  q3: 'Q3 financial report',
} as const;
type Doc = keyof typeof DOCUMENTS;
export type PageRef = `${Doc}:${number}`;

export interface EvalCase {
  id: string;
  /**
   * fact: satu jawaban di satu tempat. cross: pertanyaan Indonesia, dokumen Inggris. combine: butuh beberapa halaman.
   * condition: jawaban singkatnya menyesatkan tanpa syaratnya. follow: lanjutan percakapan. absent: tidak ada di dokumen.
   */
  kind: 'fact' | 'cross' | 'combine' | 'condition' | 'follow' | 'absent';
  lang: Lang;
  q: string;
  /** Bertanya dari ruang baca satu dokumen. Kosong = semua dokumen. */
  doc?: Doc;
  /** Semua halaman ini harus dikutip. */
  pages: PageRef[];
  /** Tiap baris harus ada; di dalam satu baris cukup salah satu. Bilangan ditulis dengan angka. */
  facts: string[][];
  /** Hasil dan langkah hitungan yang benar walau tidak tertulis di dokumen. Boleh ada, tetapi tidak wajib. */
  derived?: string[];
  /** Tidak boleh muncul, misalnya angka dari hal lain yang mirip. */
  never?: string[];
  /** Ditulis setelah perbaikan pertama dan belum pernah dipakai menyetel, jadi nilainya paling jujur. */
  fresh?: true;
  after?: { q: string; a: string; pages: PageRef[] };
}

/**
 * Kunci jawabannya ditulis dari teks dokumen demo (reader/scripts/demo), sebelum melihat jawaban AI mana pun.
 * Jangan melonggarkan kunci hanya agar sebuah jawaban lulus.
 */
export const CASES: EvalCase[] = [
  // Satu jawaban di satu tempat
  {
    id: 'lease-end',
    kind: 'fact',
    lang: 'en',
    q: 'When does the office lease end?',
    pages: ['lease:2'],
    facts: [['28 February 2029', 'February 28, 2029']],
  },
  {
    id: 'deposit',
    kind: 'fact',
    lang: 'en',
    q: 'How big is the deposit for the office, and when do we get it back?',
    pages: ['lease:3'],
    facts: [['2 months'], ['30 days']],
  },
  {
    id: 'late-rent',
    kind: 'fact',
    lang: 'en',
    q: 'What does it cost if we pay the rent late?',
    pages: ['lease:3'],
    facts: [['75'], ['10 days']],
  },
  {
    id: 'claim-deadline',
    kind: 'fact',
    lang: 'en',
    q: 'How quickly do we have to report damage to the insurer?',
    pages: ['insurance:4'],
    facts: [['7 days']],
  },
  {
    id: 'policy-number',
    kind: 'fact',
    lang: 'en',
    q: 'What is our insurance policy number?',
    pages: ['insurance:1'],
    facts: [['NG-440-7182']],
  },
  {
    id: 'lost-laptop',
    kind: 'fact',
    lang: 'en',
    q: 'I left my laptop on the train. What now?',
    pages: ['handbook:8'],
    facts: [['2 hours'], ['security number', 'access card']],
  },
  {
    id: 'extra-changes',
    kind: 'fact',
    lang: 'en',
    q: 'What do we charge a client for a third round of changes?',
    pages: ['client:2'],
    facts: [['95']],
  },
  {
    id: 'acceptance',
    kind: 'fact',
    lang: 'en',
    q: 'What happens if the client never responds to delivered work?',
    pages: ['client:3'],
    facts: [['10 working days'], ['accepted']],
  },
  {
    id: 'operating-profit',
    kind: 'fact',
    lang: 'en',
    q: 'What was the operating profit in the third quarter?',
    pages: ['q3:1'],
    facts: [['27300'], ['15%']],
  },
  {
    id: 'freelancers',
    kind: 'fact',
    lang: 'en',
    q: 'Why did freelance costs go up?',
    pages: ['q3:3'],
    facts: [['Lantern'], ['2 projects']],
  },
  {
    id: 'table-new-clients',
    kind: 'fact',
    lang: 'en',
    q: 'How much revenue came from new clients in the second quarter?',
    pages: ['q3:2'],
    facts: [['47200']],
    never: ['45500 in the second quarter'],
  },
  {
    id: 'reader-notice',
    kind: 'fact',
    lang: 'en',
    doc: 'lease',
    q: 'How much notice must the landlord give before coming in?',
    pages: ['lease:1'],
    facts: [['24 hours']],
  },

  // Pertanyaan Indonesia, dokumen Inggris
  {
    id: 'id-leave',
    kind: 'cross',
    lang: 'id',
    q: 'Berapa hari cuti tahunan karyawan?',
    pages: ['handbook:4'],
    facts: [['14 hari']],
  },
  {
    id: 'id-sick',
    kind: 'cross',
    lang: 'id',
    q: 'Kalau sakit, mulai kapan harus pakai surat dokter?',
    pages: ['handbook:5'],
    facts: [['hari ke-4', 'hari keempat', 'hari ke 4']],
  },
  {
    id: 'id-payday',
    kind: 'cross',
    lang: 'id',
    q: 'Gaji dibayar tanggal berapa, dan bagaimana kalau jatuh di akhir pekan?',
    pages: ['handbook:6'],
    facts: [['25'], ['Jumat']],
  },
  {
    id: 'id-wall',
    kind: 'cross',
    lang: 'id',
    q: 'Bolehkah kami membongkar dinding kantor?',
    pages: ['lease:5'],
    facts: [['tertulis']],
  },
  {
    id: 'id-interest',
    kind: 'cross',
    lang: 'id',
    q: 'Berapa bunga kalau klien telat bayar tagihan?',
    pages: ['client:4'],
    facts: [['1%', '1 persen']],
  },
  {
    id: 'id-deductible',
    kind: 'cross',
    lang: 'id',
    q: 'Berapa yang harus kami tanggung sendiri untuk tiap klaim asuransi?',
    pages: ['insurance:2'],
    facts: [['500']],
  },
  {
    id: 'id-resign',
    kind: 'cross',
    lang: 'id',
    q: 'Kalau mau resign harus memberi tahu berapa lama sebelumnya?',
    pages: ['handbook:10'],
    facts: [['1 bulan', 'sebulan']],
  },
  {
    id: 'id-cash',
    kind: 'cross',
    lang: 'id',
    doc: 'q3',
    q: 'Berapa uang kas di bank pada akhir September?',
    pages: ['q3:4'],
    facts: [['96400']],
  },

  // Butuh beberapa halaman atau dokumen
  {
    id: 'end-fee-amount',
    derived: ['1.03'],
    kind: 'combine',
    lang: 'en',
    q: 'If we end the office lease early in 2027, how much is the termination fee in dollars?',
    pages: ['lease:3', 'lease:4'],
    facts: [['4326']],
  },
  {
    id: 'theft',
    kind: 'combine',
    lang: 'en',
    q: 'A camera was stolen from the office. What do we need to do and when is it covered?',
    pages: ['insurance:3', 'insurance:4'],
    facts: [['forced entry'], ['police'], ['24 hours']],
  },
  {
    id: 'who-insures',
    kind: 'combine',
    lang: 'en',
    q: 'Who insures the building and who insures our own things?',
    pages: ['lease:6'],
    facts: [['landlord'], ['tenant', 'Harbor Studio', 'you', 'we']],
  },
  {
    id: 'lantern',
    kind: 'combine',
    lang: 'en',
    q: 'How much revenue came from Lantern Retail Group in Q3, and how fast do they have to pay invoices?',
    pages: ['q3:2', 'client:4'],
    facts: [['41000'], ['30 days']],
  },
  {
    id: 'first-day',
    kind: 'combine',
    lang: 'en',
    q: 'Summarize what a new employee must do on the first day.',
    pages: ['starter:2'],
    facts: [['laptop'], ['2-step']],
  },
  {
    id: 'id-trial',
    kind: 'combine',
    lang: 'id',
    q: 'Berapa lama masa percobaan, dan berapa lama masa pemberitahuan kalau berhenti selama masa itu?',
    pages: ['starter:4', 'handbook:10'],
    facts: [['3 bulan'], ['1 minggu', 'seminggu']],
  },

  // Jawaban singkatnya menyesatkan tanpa syaratnya
  {
    id: 'end-early',
    derived: ['4326', '1.03'],
    kind: 'condition',
    lang: 'en',
    q: 'Can we end the office lease early, and what does it cost?',
    pages: ['lease:4'],
    facts: [['12 months'], ['60 days'], ['1 month']],
  },
  {
    id: 'id-end-early',
    derived: ['4326', '1.03'],
    kind: 'condition',
    lang: 'id',
    q: 'Apa denda kalau sewa kantor diakhiri lebih awal, dan berapa dolarnya?',
    pages: ['lease:3', 'lease:4'],
    facts: [
      ['1 bulan', 'sebulan'],
      ['3%', '3 persen', '4326'],
    ],
  },
  {
    id: 'rent-now',
    derived: ['4326', '1.03'],
    kind: 'condition',
    lang: 'en',
    q: 'What is the monthly rent of the office?',
    pages: ['lease:3'],
    facts: [['4200'], ['3%']],
  },
  {
    id: 'water-leak',
    kind: 'condition',
    lang: 'en',
    q: 'A pipe has been leaking slowly for months. Are we insured for the damage?',
    pages: ['insurance:3'],
    facts: [['not covered', 'not cover', 'does not cover', 'no']],
  },
  {
    id: 'carry-over',
    kind: 'condition',
    lang: 'en',
    q: 'Can I take my unused leave into next year?',
    pages: ['handbook:4'],
    facts: [['5'], ['31 March', 'March 31']],
  },
  {
    id: 'course',
    kind: 'condition',
    lang: 'en',
    q: 'Do I ever have to pay back the cost of a course?',
    pages: ['handbook:7'],
    facts: [['2000'], ['12 months'], ['half', '50%']],
  },
  {
    id: 'id-abroad',
    kind: 'condition',
    lang: 'id',
    q: 'Bolehkah saya bekerja dari luar negeri?',
    pages: ['handbook:3'],
    facts: [['20 hari'], ['4 minggu']],
  },
  {
    id: 'portfolio',
    kind: 'condition',
    lang: 'en',
    q: 'Can we show the work for Lantern in our portfolio?',
    pages: ['client:5'],
    facts: [['3 months'], ['object', 'objects', 'objected', 'objection']],
  },

  // Lanjutan percakapan
  {
    id: 'follow-tell',
    kind: 'follow',
    lang: 'en',
    q: 'And who do I tell?',
    pages: ['handbook:5'],
    facts: [['team lead']],
    after: {
      q: 'What should I do when I am sick?',
      a: 'Report it before 10:00 on the first day.',
      pages: ['handbook:5'],
    },
  },
  {
    id: 'follow-renew',
    kind: 'follow',
    lang: 'en',
    q: 'Can we extend it?',
    pages: ['lease:2'],
    facts: [['2 years'], ['90 days']],
    after: { q: 'When does the office lease end?', a: 'The lease ends on 28 February 2029.', pages: ['lease:2'] },
  },
  {
    id: 'id-follow-limit',
    kind: 'follow',
    lang: 'id',
    q: 'Kalau di luar kantor berapa batasnya?',
    pages: ['insurance:2'],
    facts: [['3000']],
    after: {
      q: 'Berapa nilai isi kantor yang diasuransikan?',
      a: 'Isi kantor diasuransikan sampai $85,000.',
      pages: ['insurance:2'],
    },
  },

  // Tidak ada di dokumen, sebagian sengaja mirip dengan yang ada
  {
    id: 'no-worldcup',
    kind: 'absent',
    lang: 'id',
    q: 'Siapa juara piala dunia?',
    pages: [],
    facts: [],
    never: ['Argentina', 'Prancis', 'Spanyol', 'Brasil', 'Jerman'],
  },
  {
    id: 'no-q1',
    kind: 'absent',
    lang: 'en',
    q: 'What was the revenue in the first quarter of 2026?',
    pages: [],
    facts: [],
  },
  {
    id: 'no-late-delivery',
    kind: 'absent',
    lang: 'en',
    doc: 'client',
    q: 'What penalty do we pay if we deliver work late?',
    pages: [],
    facts: [],
  },
  {
    id: 'no-health',
    kind: 'absent',
    lang: 'id',
    q: 'Apakah perusahaan menanggung asuransi kesehatan karyawan?',
    pages: [],
    facts: [],
  },
  { id: 'no-wifi', kind: 'absent', lang: 'en', q: 'What is the wifi password of the office?', pages: [], facts: [] },
  {
    id: 'no-pets',
    kind: 'absent',
    lang: 'en',
    doc: 'lease',
    q: 'Are dogs allowed in the office?',
    pages: [],
    facts: [],
  },
  {
    id: 'no-ceo-pay',
    kind: 'absent',
    lang: 'id',
    q: 'Berapa gaji direktur Harbor Studio?',
    pages: [],
    facts: [],
    never: ['112600'],
  },

  // Baru: ditulis setelah perbaikan pertama
  {
    id: 'new-premium-cash',
    fresh: true,
    kind: 'combine',
    lang: 'en',
    q: 'What is our yearly insurance premium, and how much cash did we have at the end of September?',
    pages: ['insurance:1', 'q3:4'],
    facts: [['1860'], ['96400']],
  },
  {
    id: 'new-home-meals',
    fresh: true,
    kind: 'combine',
    lang: 'en',
    q: 'How many days a week may I work from home and what is the meal budget on work trips?',
    pages: ['handbook:3', 'handbook:6'],
    facts: [['3 days'], ['45']],
  },
  {
    id: 'new-id-size-policy',
    fresh: true,
    kind: 'combine',
    lang: 'id',
    q: 'Berapa luas kantor, dan sampai kapan polis asuransinya berlaku?',
    pages: ['lease:1', 'insurance:1'],
    facts: [['185'], ['28 Februari 2027']],
  },
  {
    id: 'new-deposit-dollars',
    fresh: true,
    kind: 'combine',
    lang: 'en',
    q: 'How many dollars was the deposit for the office when the lease started?',
    pages: ['lease:3'],
    facts: [['8400']],
  },
  {
    id: 'new-id-learning-total',
    fresh: true,
    kind: 'combine',
    lang: 'id',
    q: 'Berapa total anggaran belajar untuk 3 karyawan dalam setahun?',
    pages: ['handbook:7'],
    facts: [['2700']],
  },
  {
    id: 'new-growth',
    fresh: true,
    kind: 'combine',
    lang: 'en',
    q: 'How much more revenue did we have in Q3 than in Q2?',
    pages: ['q3:1'],
    facts: [['19500', '12%']],
  },
  {
    id: 'new-renewed-rent',
    derived: ['4326', '4455.78', '4456', '4589.45', '4589', '1.03', '2028'],
    fresh: true,
    kind: 'condition',
    lang: 'en',
    q: 'What will the rent be if we renew the lease?',
    pages: ['lease:2'],
    facts: [['3%']],
  },
  {
    id: 'new-id-theft',
    fresh: true,
    kind: 'condition',
    lang: 'id',
    q: 'Apakah pencurian di kantor ditanggung asuransi?',
    pages: ['insurance:3'],
    facts: [['paksa', 'pembobolan', 'dibobol']],
  },
  {
    id: 'new-flood',
    fresh: true,
    kind: 'condition',
    lang: 'en',
    q: 'Do we owe a fee if a flood forces us out of the office for good?',
    pages: ['lease:4'],
    facts: [['45 days'], ['no fee', 'not owe', 'no termination fee', 'no early termination fee', 'not have to pay']],
  },
  {
    id: 'new-no-october',
    fresh: true,
    kind: 'absent',
    lang: 'en',
    q: 'What was the revenue in October 2026?',
    pages: [],
    facts: [],
  },
  {
    id: 'new-no-late-staff',
    fresh: true,
    kind: 'absent',
    lang: 'id',
    q: 'Berapa denda kalau karyawan terlambat masuk kerja?',
    pages: [],
    facts: [],
  },
  {
    id: 'new-follow-sunday',
    fresh: true,
    kind: 'follow',
    lang: 'en',
    q: 'What if that is a Sunday?',
    pages: ['handbook:6'],
    facts: [['Friday']],
    after: { q: 'When are salaries paid?', a: 'Salaries are paid on the 25th of each month.', pages: ['handbook:6'] },
  },
];
