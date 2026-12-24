import { AiError, DIMENSIONS, Gemini } from './gemini.js';

const answer = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
const vector = Array<number>(DIMENSIONS).fill(0.1);

describe('Gemini', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mengirim kunci di header, bukan di alamat, dan mengembalikan satu vektor per teks', async () => {
    answer(200, { embeddings: [{ values: vector }, { values: vector }] });
    expect(await new Gemini().embed('kunci', ['a', 'b'])).toHaveLength(2);
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).not.toContain('kunci');
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'kunci' });
    expect(JSON.parse(init?.body as string).requests[1]).toMatchObject({
      content: { parts: [{ text: 'b' }] },
      outputDimensionality: DIMENSIONS,
    });
  });

  it.each([
    [400, 'API key not valid. Please pass a valid API key.', 'Gemini does not accept this API key', false],
    [403, 'denied', 'Gemini does not accept this API key', false],
    [429, 'quota', 'The Gemini limit for this key is reached. Try again later', true],
    [503, 'overloaded', 'Gemini did not answer', true],
    [400, 'bad request', 'Gemini could not process this request', false],
  ])('menjelaskan jawaban %i (%s)', async (status, message, expected, temporary) => {
    answer(status, { error: { message } });
    const error = await new Gemini().embed('kunci', ['a']).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect(error).toMatchObject({ message: expected, temporary });
  });

  it('menolak jawaban yang jumlah atau ukurannya salah', async () => {
    answer(200, { embeddings: [{ values: [0.1] }] });
    await expect(new Gemini().embed('kunci', ['a'])).rejects.toThrow('could not be read');
  });

  const event = (text: string, finishReason?: string) =>
    `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }] })}\n\n`;
  const request = { system: 'Aturan', turns: [{ role: 'user' as const, text: 'Halo' }] };
  const collect = async (gemini = new Gemini()) => {
    const parts: string[] = [];
    for await (const part of gemini.write('kunci', request, new AbortController().signal)) parts.push(part);
    return parts;
  };

  it('membaca jawaban sepotong demi sepotong, juga jika satu baris terpotong di tengah', async () => {
    const [head, tail] = [event('Ya, ').slice(0, 30), event('Ya, ').slice(30) + event('bisa.', 'STOP')];
    const body = new ReadableStream({
      start(c) {
        for (const part of [head, tail]) c.enqueue(new TextEncoder().encode(part));
        c.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)));
    expect(await collect()).toEqual(['Ya, ', 'bisa.']);
  });

  it('memakai model kedua saat jatah model pertama habis, tetapi tidak saat kuncinya salah', async () => {
    const mock = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 429 }));
    vi.stubGlobal('fetch', mock.mockResolvedValueOnce(new Response(event('Ya', 'STOP'))));
    expect(await collect()).toEqual(['Ya']);
    expect(String(mock.mock.calls[1][0])).toContain('flash-lite');
    mock.mockReset().mockResolvedValue(new Response('{}', { status: 403 }));
    await expect(collect()).rejects.toThrow('does not accept');
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('pindah ke cadangan jika model utama diam, lalu mendahulukan cadangan selama yang utama sibuk', async () => {
    vi.useFakeTimers();
    try {
      const models: string[] = [];
      vi.stubGlobal('fetch', (url: string, { signal }: { signal: AbortSignal }) => {
        models.push(/models\/([^:]+)/.exec(url)![1]);
        if (url.includes('lite')) return Promise.resolve(new Response(event('Ya.', 'STOP')));
        // Menjawab 200, tetapi tidak pernah mengirim teks.
        const silent = new ReadableStream({
          start: (c) => signal.addEventListener('abort', () => c.error(new Error('abort'))),
        });
        return Promise.resolve(new Response(silent));
      });
      const gemini = new Gemini();
      const first = collect(gemini);
      await vi.advanceTimersByTimeAsync(12_000);
      expect(await first).toEqual(['Ya.']);
      expect(await collect(gemini)).toEqual(['Ya.']);
      expect(models).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);

      await vi.advanceTimersByTimeAsync(2 * 60_000);
      const later = collect(gemini);
      await vi.advanceTimersByTimeAsync(12_000);
      await later;
      expect(models.slice(3)).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('jawaban yang terpotong atau ditolak tidak dianggap selesai', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(event('Ya, teta', 'MAX_TOKENS'))));
    await expect(collect()).rejects.toThrow('stopped halfway');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(event('', 'SAFETY'))));
    await expect(collect()).rejects.toThrow('declined');
  });
});
