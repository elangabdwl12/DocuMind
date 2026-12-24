import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';
import { demoFile } from '../demo/demo-files.js';

/**
 * Tempat menyimpan PDF: satu folder per workspace di disk server.
 * Hanya kelas ini yang tahu letak berkas, jadi untuk pindah ke penyimpanan cloud cukup bagian ini yang diganti.
 * Demo online tidak menyimpan apa pun: isinya hanya PDF contoh yang ikut di dalam kodenya.
 */
@Injectable()
export class FileStorage {
  private readonly root = resolve(process.env.STORAGE_DIR ?? './storage');

  /** Ditulis ke berkas sementara lalu diganti namanya, jadi tidak pernah ada PDF yang baru separuh tertulis. */
  async save(workspaceId: string, documentId: string, data: Buffer) {
    const path = this.path(workspaceId, documentId);
    const temporary = `${path}.${randomUUID()}.tmp`;
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(temporary, data);
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }

  /** null jika berkasnya tidak ada. */
  async open(workspaceId: string, documentId: string): Promise<{ stream: Readable; size: number } | null> {
    try {
      const file = await open(isDemoMode() ? demoFile(documentId) : this.path(workspaceId, documentId));
      return { stream: file.createReadStream(), size: (await file.stat()).size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async remove(workspaceId: string, documentId: string) {
    await rm(this.path(workspaceId, documentId), { force: true });
  }

  async removeWorkspace(workspaceId: string) {
    await rm(join(this.root, workspaceId), { recursive: true, force: true });
  }

  private path(workspaceId: string, documentId: string) {
    return join(this.root, workspaceId, `${documentId}.pdf`);
  }
}
