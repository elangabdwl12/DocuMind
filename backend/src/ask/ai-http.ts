import { ServiceUnavailableException } from '@nestjs/common';
import { AiError } from '../ai/gemini.js';

export const NOT_CONNECTED = 'Connect Gemini in Settings first';

/** Masalah di pihak Gemini menjadi jawaban 503 dengan alasan yang bisa dibaca pengguna. */
export const asHttpError = (error: unknown) =>
  error instanceof AiError ? new ServiceUnavailableException(error.message) : error;
