import { Injectable, Logger } from '@nestjs/common';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';

const EMBEDDING_MODEL = 'gemini-embedding-2';
/** Yang kedua lebih ringan dan jatahnya terpisah: dipakai saat yang pertama penuh atau sedang sibuk. */
const WRITING_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
/** Termasuk token berpikir model. Jawabannya sendiri pendek. */
const MAX_TOKENS = 6000;
const WRITING_TIMEOUT_MS = 90_000;
/** Batas tunggu tiap model. Yang pertama pendek, agar cadangannya masih sempat menjawab. */
const FIRST_TEXT_MS = [12_000, 30_000];
const WHOLE_JSON_MS = [25_000, 60_000];
/** Selama ini model yang sibuk ditaruh di urutan terakhir, agar tiap pertanyaan tidak ikut menunggunya. */
const BUSY_MS = 2 * 60_000;
/** Harus sama dengan ukuran kolom embedding di database. */
export const DIMENSIONS = 768;

/** Pesannya aman ditampilkan. temporary = mungkin berhasil jika dicoba lagi. */
export class AiError extends Error {
  constructor(
    message: string,
    readonly temporary = false,
  ) {
    super(message);
  }
}

/** Gemini membedakan teks yang dicari dan pertanyaan pencari lewat awalan ini. */
export const asDocument = (name: string, text: string) => `title: ${name} | text: ${text}`;
export const asQuery = (text: string) => `task: search result | query: ${text}`;

export interface WriteRequest {
  /** Aturan dari DocuMind. Teks dokumen dan pertanyaan selalu ada di turns, terpisah dari aturan. */
  system: string;
  turns: { role: 'user' | 'model'; text: string }[];
}

interface Reply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
}

const textOf = (reply: Reply) =>
  (reply.candidates?.[0]?.content?.parts ?? []).map((p) => (p.thought ? '' : (p.text ?? ''))).join('');

@Injectable()
export class Gemini {
  private readonly logger = new Logger(Gemini.name);
  private busyUntil = 0;
  /**
   * Demo online mendahulukan model ringan: jatah gratisnya jauh lebih besar, dan model itulah yang dinilai di README.
   * Evaluasi menggantinya dengan satu model, agar jelas model mana yang dinilai.
   */
  writingModels = isDemoMode() ? WRITING_MODELS.toReversed() : WRITING_MODELS;

  /** Mengubah teks menjadi vektor: deretan angka yang berdekatan jika artinya mirip. */
  async embed(key: string, texts: string[], timeoutMs = 30_000): Promise<number[][]> {
    const model = `models/${EMBEDDING_MODEL}`;
    const requests = texts.map((text) => ({
      model,
      content: { parts: [{ text }] },
      outputDimensionality: DIMENSIONS,
    }));
    const signal = AbortSignal.timeout(timeoutMs);
    const res = await this.post(key, `${EMBEDDING_MODEL}:batchEmbedContents`, { requests }, signal);
    const body = await readJson<{ embeddings?: { values?: number[] }[] }>(res);
    const vectors = body.embeddings?.map((e) => e.values ?? []) ?? [];
    if (vectors.length !== texts.length || vectors.some((v) => v.length !== DIMENSIONS)) throw new AiError(UNREADABLE);
    return vectors;
  }

  /** Jawaban teks, sepotong demi sepotong selagi ditulis. */
  async *write(key: string, request: WriteRequest, stop: AbortSignal): AsyncGenerator<string> {
    // Model hanya bisa diganti sebelum ada teks yang tampil, jadi teks pertama ditunggu di dalam percobaan.
    const { events, first } = await this.tryModels(FIRST_TEXT_MS, stop, async (model, signal) => {
      const events = readEvents(await this.ask(key, `${model}:streamGenerateContent?alt=sse`, request, {}, signal));
      for (;;) {
        const next = await events.next();
        if (next.done) throw new AiError(DECLINED);
        if (textOf(next.value)) return { events, first: next.value };
      }
    });
    yield textOf(first);
    let finish = first.candidates?.[0]?.finishReason;
    for await (const reply of events) {
      finish = reply.candidates?.[0]?.finishReason ?? finish;
      const text = textOf(reply);
      if (text) yield text;
    }
    if (finish !== 'STOP') throw new AiError('The answer stopped halfway. Ask again', true);
  }

  /** Jawaban berupa JSON menurut skema. Isinya tetap harus diperiksa pemanggil. */
  async writeJson(key: string, request: WriteRequest, schema: object): Promise<unknown> {
    const config = { responseMimeType: 'application/json', responseJsonSchema: schema };
    const reply = await this.tryModels(WHOLE_JSON_MS, null, async (model, signal) =>
      readJson<Reply>(await this.ask(key, `${model}:generateContent`, request, config, signal)),
    );
    if (reply.candidates?.[0]?.finishReason !== 'STOP') throw new AiError(DECLINED);
    try {
      return JSON.parse(textOf(reply)) as unknown;
    } catch {
      throw new AiError(UNREADABLE);
    }
  }

  /** Menjalankan pekerjaan dengan model utama, lalu dengan cadangannya jika yang utama sibuk atau terlalu lama. */
  private async tryModels<T>(
    limits: number[],
    stop: AbortSignal | null,
    run: (model: string, signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const [main] = this.writingModels;
    const models = Date.now() < this.busyUntil ? this.writingModels.toReversed() : this.writingModels;
    const overall = AbortSignal.any([...(stop ? [stop] : []), AbortSignal.timeout(WRITING_TIMEOUT_MS)]);
    for (const [i, model] of models.entries()) {
      const patience = new AbortController();
      const timer = setTimeout(() => patience.abort(), limits[i]);
      try {
        return await run(model, AbortSignal.any([overall, patience.signal]));
      } catch (error) {
        if (!(error instanceof AiError) || !error.temporary || overall.aborted) throw error;
        // Jatah yang habis (429) milik satu kunci saja, jadi tidak dihitung sebagai model yang sibuk.
        if (model === main && error.message === NO_ANSWER) this.busyUntil = Date.now() + BUSY_MS;
        if (i === models.length - 1) throw error;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new AiError(NO_ANSWER, true);
  }

  private ask(key: string, path: string, request: WriteRequest, config: object, signal: AbortSignal) {
    const body = {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: request.turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
      generationConfig: { maxOutputTokens: MAX_TOKENS, thinkingConfig: { thinkingLevel: 'LOW' }, ...config },
    };
    return this.post(key, path, body, signal);
  }

  private async post(key: string, path: string, body: object, signal: AbortSignal) {
    // Alamat lain hanya dipakai test, agar tidak memanggil Google sungguhan.
    const origin = process.env.GEMINI_URL ?? 'https://generativelanguage.googleapis.com';
    let res: Response;
    try {
      res = await fetch(`${origin}/v1beta/models/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal,
      });
    } catch {
      if (!signal.aborted) this.logger.warn('Gemini tidak menjawab');
      throw new AiError(NO_ANSWER, true);
    }
    if (res.ok) return res;
    // Hanya kode statusnya: pesan asli Google bisa memuat potongan kunci atau isi dokumen.
    this.logger.warn(`Gemini menjawab ${res.status} untuk ${path.split(':')[0]}`);
    const { error } = ((await res.json().catch(() => null)) ?? {}) as { error?: { message?: string } };
    throw toAiError(res.status, error?.message ?? '');
  }
}

const NO_ANSWER = 'Gemini did not answer';
const DECLINED = 'Gemini declined to answer this';
const UNREADABLE = 'Gemini gave an answer that could not be read';

async function readJson<T>(res: Response) {
  try {
    return (await res.json()) as T;
  } catch {
    throw new AiError(NO_ANSWER, true);
  }
}

/** Server-sent events: tiap baris "data: {...}" adalah satu potongan jawaban. */
async function* readEvents(res: Response): AsyncGenerator<Reply> {
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for await (const part of res.body!) {
      const lines = (rest + decoder.decode(part, { stream: true })).split('\n');
      rest = lines.pop()!;
      for (const line of lines) if (line.startsWith('data:')) yield JSON.parse(line.slice(5)) as Reply;
    }
  } catch {
    throw new AiError(NO_ANSWER, true);
  }
}

function toAiError(status: number, message: string) {
  // Gemini menjawab 400, bukan 401, untuk kunci yang salah.
  if (status === 401 || status === 403 || (status === 400 && /API key/i.test(message))) {
    return new AiError('Gemini does not accept this API key');
  }
  if (status === 429) return new AiError('The Gemini limit for this key is reached. Try again later', true);
  if (status >= 500) return new AiError(NO_ANSWER, true);
  return new AiError('Gemini could not process this request');
}
