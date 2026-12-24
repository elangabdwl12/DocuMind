import { CASES, DOCUMENTS, type EvalCase } from './cases.js';
import { mentions, passed, score } from './score.js';

const rent: EvalCase = {
  id: 'rent',
  kind: 'fact',
  lang: 'en',
  q: 'What is the rent?',
  pages: ['lease:3'],
  facts: [['4200'], ['2 months']],
};
const seen = 'The monthly rent is $4,200. The deposit is two months’ rent. What is the rent?';
const good = {
  answer: 'The rent is $4,200 and the deposit is two months [1].',
  sent: rent.pages,
  cited: rent.pages,
  seen,
};

describe('mentions', () => {
  it.each([
    ['Biayanya Rp18.000 per lembar', '18000', true],
    ['at least 14 days', '4', false],
    ['selama dua minggu', '2 minggu', true],
    ['sebesar 3 % setahun', '3%', true],
    ['$42,000', '4200', false],
  ])('"%s" menyebut "%s": %s', (text, phrase, expected) => expect(mentions(text, phrase)).toBe(expected));
});

describe('score', () => {
  it('lulus jika fakta, sumber, angka, dan bahasanya benar', () => {
    expect(score(rent, good).notes).toEqual([]);
    expect(passed(score(rent, good))).toBe(true);
  });

  it('menandai fakta yang hilang, sumber yang salah, dan angka yang dikarang', () => {
    const result = score(rent, { ...good, answer: 'The rent is $5,100 [1].', cited: ['lease:1'] });
    expect(result).toMatchObject({ found: true, cited: false, correct: false, grounded: false, language: true });
    expect(result.notes).toContain('angka tanpa asal: 5100');
  });

  it('jawaban dalam bahasa lain tidak lulus', () => {
    expect(score({ ...rent, lang: 'id' }, good).language).toBe(false);
    expect(score(rent, { ...good, answer: 'The passages say $4,200 and two months.' }).language).toBe(false);
  });

  it.each([
    ['The documents do not contain information about dogs.', true],
    ['Dokumen tersebut tidak memuat informasi tentang hal itu.', true],
    ['Yes, dogs are allowed in the office.', false],
  ])('pertanyaan tanpa jawaban: "%s"', (answer, correct) => {
    const absent: EvalCase = { ...rent, kind: 'absent', pages: [], facts: [] };
    expect(score(absent, { answer, sent: [], cited: [], seen: '' }).correct).toBe(correct);
  });
});

describe('CASES', () => {
  it('nomornya unik, dan yang ada jawabannya punya sumber serta fakta', () => {
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
    for (const c of CASES) {
      expect(c.facts.length > 0 && c.pages.length > 0, c.id).toBe(c.kind !== 'absent');
      for (const ref of c.pages) expect(ref.split(':')[0] in DOCUMENTS, ref).toBe(true);
    }
  });
});
