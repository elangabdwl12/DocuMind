import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FileStorage } from '../storage/file-storage.js';
import { DocumentsService } from './documents.service.js';
import type { CreateDocumentDto } from './dto/document.dto.js';
import { MAX_DOCUMENTS, MAX_WORKSPACE_BYTES } from './limits.js';
import { ReadingQueue } from './reading-queue.js';

/**
 * Unggah dalam dua langkah: minta izin (create), lalu kirim berkasnya (receive).
 * Izin mencatat dokumen berstatus UPLOADING, sehingga ukurannya sudah ikut dihitung sebelum berkas tiba.
 */
@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly storage: FileStorage,
    private readonly queue: ReadingQueue,
  ) {}

  async create(actor: CurrentMembership, { name, sizeBytes, folderId }: CreateDocumentDto) {
    const { workspaceId, userId } = actor;
    if (folderId) await this.documents.assertFolder(workspaceId, folderId);
    const { id } = await this.prisma.$transaction(async (tx) => {
      // Kunci baris workspace: dua unggahan bersamaan tidak bisa sama-sama lolos dari batas penyimpanan.
      await tx.$queryRaw`SELECT 1 FROM "Workspace" WHERE id = ${workspaceId} FOR UPDATE`;
      const { _count, _sum } = await tx.document.aggregate({
        where: { workspaceId },
        _count: true,
        _sum: { sizeBytes: true },
      });
      if (_count >= MAX_DOCUMENTS) {
        throw new ConflictException('This workspace already has 500 documents. Delete some first');
      }
      if ((_sum.sizeBytes ?? 0) + sizeBytes > MAX_WORKSPACE_BYTES) {
        throw new ConflictException('This workspace has used its 100 MB of storage. Delete some documents first');
      }
      return tx.document.create({
        data: { workspaceId, uploadedById: userId, folderId, name, sizeBytes },
        select: { id: true },
      });
    });
    return this.documents.get(actor, id);
  }

  /** Berkas yang ditolak atau terputus tidak meninggalkan apa-apa: catatannya langsung dihapus. */
  async receive(actor: CurrentMembership, id: string, request: Request) {
    const { workspaceId, userId } = actor;
    const where = { id, workspaceId, uploadedById: userId, status: 'UPLOADING' } as const;
    const doc = await this.prisma.document.findFirst({ where, select: { sizeBytes: true } });
    if (!doc) {
      request.resume(); // habiskan kiriman agar browser sempat menerima jawaban
      throw new NotFoundException('Document not found');
    }
    try {
      await this.storage.save(workspaceId, id, await readPdf(request, doc.sizeBytes));
    } catch (error) {
      await this.prisma.document.deleteMany({ where });
      throw error;
    }
    const { count } = await this.prisma.document.updateMany({ where, data: { status: 'READING' } });
    if (count === 0) {
      // Dokumennya dihapus saat berkas masih dikirim.
      await this.storage.remove(workspaceId, id);
      throw new NotFoundException('Document not found');
    }
    this.queue.add(id);
    return this.documents.get(actor, id);
  }
}

/** Ukuran dicek sebelum isinya diterima, jadi memori yang terpakai tidak pernah melebihi batas satu PDF. */
export async function readPdf(request: Request, expectedBytes: number) {
  if (Number(request.headers['content-length']) !== expectedBytes) {
    request.resume();
    throw new BadRequestException('The file changed while it was being uploaded. Try again');
  }
  const parts: Buffer[] = [];
  try {
    for await (const part of request) parts.push(part as Buffer);
  } catch {
    throw new BadRequestException('The upload was interrupted. Try again');
  }
  const data = Buffer.concat(parts);
  // Isi berkas yang menentukan, bukan nama atau tipe kiriman browser. Beberapa PDF punya sedikit data sebelum tandanya.
  if (!data.subarray(0, 1024).includes('%PDF-')) {
    throw new BadRequestException('This file is damaged or is not a real PDF');
  }
  return data;
}
