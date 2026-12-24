import { t, translate } from '@/lib/i18n';

/**
 * Pembungkus fetch untuk API backend.
 * - Token login ada di cookie httpOnly; browser mengirimnya otomatis (credentials: 'include').
 * - Error diubah menjadi ApiError dengan pesan yang siap ditampilkan.
 * - 401 di luar login/daftar berarti sesi berakhir: aplikasi diberi tahu lewat event "documind:logout".
 */
const BASE_URL = import.meta.env.VITE_API_URL || '/api';
/** Alamat lengkap untuk yang memuat datanya sendiri, misalnya PDF.js. */
export const apiUrl = (path: string) => new URL(`${BASE_URL}${path}`, window.location.origin).toString();
export const LOGOUT_EVENT = 'documind:logout';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function toError(status: number, body: unknown) {
  const data = body as { message?: string | string[] } | null;
  // NestJS mengirim message berupa string, atau array string untuk error validasi.
  const msg = Array.isArray(data?.message)
    ? data.message.map((m) => translate(m)).join(', ')
    : translate(data?.message ?? '');
  return new ApiError(status, msg || t('Something went wrong. Please try again'));
}

const SESSION_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/me'];

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal) {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (e) {
    // Request yang sengaja dibatalkan (mis. kata kunci pencarian berubah) diteruskan apa adanya.
    if (signal?.aborted) throw e;
    throw new ApiError(0, t('Cannot reach the server. Check your connection'));
  }

  if (res.status === 401 && !SESSION_ENDPOINTS.includes(path)) {
    window.dispatchEvent(new Event(LOGOUT_EVENT));
  }
  if (!res.ok) throw toError(res.status, await res.json().catch(() => null));
  return res;
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await send(method, path, body, signal);
  return (res.status === 204 ? null : await res.json().catch(() => null)) as T;
}

/** Jawaban yang datang bertahap: satu objek JSON per baris. */
async function stream<T>(path: string, body: unknown, onEvent: (event: T) => void, signal: AbortSignal) {
  const res = await send('POST', path, body, signal);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + value).split('\n');
    rest = lines.pop()!;
    for (const line of lines) if (line) onEvent(JSON.parse(line) as T);
  }
}

/** XMLHttpRequest, karena fetch belum bisa melaporkan kemajuan kirim. */
function upload(path: string, file: File, onProgress: (part: number) => void) {
  return new Promise<void>((done, fail) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `${BASE_URL}${path}`);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.upload.onprogress = (e) => onProgress(e.loaded / e.total);
    xhr.onerror = () => fail(new ApiError(0, t('Cannot reach the server. Check your connection')));
    xhr.onload = () => {
      if (xhr.status === 401) window.dispatchEvent(new Event(LOGOUT_EVENT));
      if (xhr.status < 300) done();
      else fail(toError(xhr.status, xhr.response));
    };
    xhr.send(file);
  });
}

export const api = {
  upload,
  stream,
  get: <T>(path: string, opts?: { signal?: AbortSignal }) => request<T>('GET', path, undefined, opts?.signal),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  delete: <T>(path: string) => request<T>('DELETE', path),
};
