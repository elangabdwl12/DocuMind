import { highlight } from './highlight';

const marked = (text: string, words: string[]) =>
  highlight(text, words)
    .filter((p) => p.on)
    .map((p) => p.text);

describe('highlight', () => {
  it('menandai semua kemunculan tanpa mengubah teksnya', () => {
    const text = 'Batal. Pesanan dibatalkan (5%).';
    expect(marked(text, ['batal', '5%'])).toEqual(['Batal', 'batal', '5%']);
    expect(
      highlight(text, ['batal'])
        .map((p) => p.text)
        .join(''),
    ).toBe(text);
  });

  it('tanda khusus dibaca sebagai tanda biasa, dan kata terpanjang menang', () => {
    expect(marked('v1.0 v1x0 sewaktu', ['v1.0', 'sewa', 'sewaktu'])).toEqual(['v1.0', 'sewaktu']);
    expect(marked('apa saja', [])).toEqual([]);
    expect(highlight('yearly, early', ['early'], true).filter((p) => p.on)).toHaveLength(1);
  });
});
