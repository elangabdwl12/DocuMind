import { Injectable, Logger } from '@nestjs/common';
import { FileLinks } from '../storage/file-links.js';
import { MAX_FILE_BYTES, MAX_PAGES } from './limits.js';

export interface ReadChunk {
  page: number;
  text: string;
  rects: number[][];
}

export type ReadResult = { pageCount: number; chunks: ReadChunk[] } | { error: string; pageCount?: number };

export const READER_UNAVAILABLE = 'The PDF reader could not be reached. Try again in a moment';

/** Kode alasan dari layanan pembaca → pesan untuk pengguna. */
export const REASONS: Record<string, string> = {
  password: 'This PDF is locked with a password. Remove the password and upload it again',
  damaged: 'This file is damaged or is not a real PDF',
  too_many_pages: 'This PDF has more than 100 pages',
  too_much_text: 'This PDF has more text than DocuMind can read',
  no_text: 'This PDF is a scanned image, so there is no text to read',
  too_slow: 'Reading this PDF took too long',
};

/** Batas waktu di layanan pembaca: 30 detik mengunduh dan 60 detik membaca. */
const TIMEOUT_MS = 100_000;

/** Penghubung ke layanan Python (folder reader). Yang dikirim hanya tautan sementara, bukan PDF-nya. */
@Injectable()
export class ReaderClient {
  private readonly logger = new Logger(ReaderClient.name);

  constructor(private readonly links: FileLinks) {}

  async read(workspaceId: string, documentId: string): Promise<ReadResult> {
    try {
      const res = await fetch(`${process.env.READER_URL ?? 'http://localhost:8003'}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.READER_SECRET}` },
        body: JSON.stringify({
          url: await this.links.create({ workspaceId, documentId }),
          maxBytes: MAX_FILE_BYTES,
          maxPages: MAX_PAGES,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return (await res.json()) as ReadResult;

      const { detail } = (await res.json()) as { detail?: { code?: string; pageCount?: number } | string };
      if (res.status === 422 && typeof detail === 'object' && REASONS[detail.code ?? '']) {
        return { error: REASONS[detail.code!], pageCount: detail.pageCount };
      }
      this.logger.error(`Layanan pembaca menjawab ${res.status}: ${JSON.stringify(detail)}`);
    } catch (error) {
      this.logger.error(`Layanan pembaca tidak terjangkau: ${String(error)}`);
    }
    return { error: READER_UNAVAILABLE };
  }
}
