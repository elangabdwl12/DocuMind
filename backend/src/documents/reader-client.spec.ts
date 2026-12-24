import type { FileLinks } from '../storage/file-links.js';
import { READER_UNAVAILABLE, ReaderClient } from './reader-client.js';

const links = { create: vi.fn().mockResolvedValue('http://localhost:3003/api/files/token') };
const read = () => new ReaderClient(links as unknown as FileLinks).read('w1', 'd1');
const answer = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

describe('ReaderClient', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mengirim tautan sementara dan batasnya', async () => {
    answer(200, { pageCount: 1, chunks: [] });
    expect(await read()).toEqual({ pageCount: 1, chunks: [] });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe('http://localhost:8003/read');
    expect(JSON.parse(init!.body as string)).toEqual({
      url: 'http://localhost:3003/api/files/token',
      maxBytes: 10_000_000,
      maxPages: 100,
    });
  });

  it('menerjemahkan kode alasan menjadi pesan', async () => {
    answer(422, { detail: { code: 'no_text', pageCount: 3 } });
    expect(await read()).toEqual({
      error: 'This PDF is a scanned image, so there is no text to read',
      pageCount: 3,
    });
  });

  it.each([
    ['rahasia salah', () => answer(401, { detail: 'Wrong secret' })],
    ['permintaan ditolak', () => answer(422, { detail: [{ msg: 'Field required' }] })],
    ['layanan mati', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')))],
  ])('%s: bukan salah PDF-nya, jadi bisa dicoba lagi', async (_, prepare) => {
    prepare();
    expect(await read()).toEqual({ error: READER_UNAVAILABLE });
  });
});
