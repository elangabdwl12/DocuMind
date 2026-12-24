import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { canManage } from '../common/can-manage.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FileStorage } from '../storage/file-storage.js';
import type { UpdateDocumentDto } from './dto/document.dto.js';
import { READER_UNAVAILABLE } from './reader-client.js';
import { isWaiting, ReadingQueue } from './reading-queue.js';
import { cleanTags } from './tags.js';

const documentSelect = {
  id: true,
  name: true,
  tags: true,
  status: true,
  error: true,
  sizeBytes: true,
  pageCount: true,
  uploadedById: true,
  createdAt: true,
  readStartedAt: true,
  folder: { select: { id: true, name: true } },
  uploadedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.DocumentSelect;

type DocumentRow = Prisma.DocumentGetPayload<{ select: typeof documentSelect }>;

/** Unggahan 10 MB di koneksi lambat pun selesai jauh sebelum ini. Lewat dari itu, browsernya sudah pergi. */
const ABANDONED_AFTER_MS = 30 * 60_000;

/** Setiap query menyertakan workspaceId, jadi id milik workspace lain selalu dijawab 404. */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    private readonly queue: ReadingQueue,
  ) {}

  async list(actor: CurrentMembership) {
    await this.prisma.document.deleteMany({
      where: {
        workspaceId: actor.workspaceId,
        status: 'UPLOADING',
        createdAt: { lt: new Date(Date.now() - ABANDONED_AFTER_MS) },
      },
    });
    const rows = await this.prisma.document.findMany({
      where: { workspaceId: actor.workspaceId },
      orderBy: { createdAt: 'desc' },
      select: documentSelect,
    });
    // Lanjutkan dokumen yang pembacaannya terputus, misalnya karena server dimatikan.
    for (const row of rows) if (row.status === 'READING' && isWaiting(row.readStartedAt)) this.queue.add(row.id);
    return rows.map((row) => this.toView(actor, row));
  }

  async get(actor: CurrentMembership, id: string) {
    return this.toView(actor, await this.find(actor, id));
  }

  /** Dokumen beserta teksnya, untuk ruang baca. */
  async getWithText(actor: CurrentMembership, id: string) {
    const [view, extra, chunks] = await Promise.all([
      this.get(actor, id),
      this.prisma.document.findFirst({ where: { id, workspaceId: actor.workspaceId }, select: { summary: true } }),
      this.prisma.chunk.findMany({
        where: { documentId: id, workspaceId: actor.workspaceId },
        orderBy: { position: 'asc' },
        select: { id: true, page: true, text: true, rects: true },
      }),
    ]);
    return { ...view, summary: extra?.summary ?? null, chunks };
  }

  async openFile(actor: CurrentMembership, id: string) {
    const { name } = await this.find(actor, id);
    const file = await this.storage.open(actor.workspaceId, id);
    if (!file) throw new NotFoundException('The file of this document is missing');
    return { ...file, name };
  }

  /** Baca ulang, hanya jika gagalnya bukan karena isi PDF-nya. */
  async retry(actor: CurrentMembership, id: string) {
    await this.assertManageable(actor, id);
    const { count } = await this.prisma.document.updateMany({
      where: { id, workspaceId: actor.workspaceId, status: 'FAILED', error: READER_UNAVAILABLE },
      data: { status: 'READING', error: null, readStartedAt: null },
    });
    if (count === 0) throw new ConflictException('This document cannot be read again');
    this.queue.add(id);
    return this.get(actor, id);
  }

  async update(actor: CurrentMembership, id: string, dto: UpdateDocumentDto) {
    await this.assertManageable(actor, id);
    // Tanpa pengecekan ini, dokumen bisa ditaruh di folder milik workspace lain.
    if (dto.folderId) await this.assertFolder(actor.workspaceId, dto.folderId);
    const row = await this.prisma.document.update({
      where: { id, workspaceId: actor.workspaceId },
      data: { name: dto.name, folderId: dto.folderId, tags: dto.tags && cleanTags(dto.tags) },
      select: documentSelect,
    });
    return this.toView(actor, row);
  }

  async remove(actor: CurrentMembership, id: string) {
    await this.assertManageable(actor, id);
    await this.prisma.document.delete({ where: { id, workspaceId: actor.workspaceId } });
    await this.storage.remove(actor.workspaceId, id);
  }

  async assertFolder(workspaceId: string, id: string) {
    const folder = await this.prisma.folder.findFirst({ where: { id, workspaceId }, select: { id: true } });
    if (!folder) throw new BadRequestException('Folder not found');
  }

  private async find(actor: CurrentMembership, id: string) {
    const row = await this.prisma.document.findFirst({
      where: { id, workspaceId: actor.workspaceId },
      select: documentSelect,
    });
    if (!row) throw new NotFoundException('Document not found');
    return row;
  }

  private async assertManageable(actor: CurrentMembership, id: string) {
    const row = await this.prisma.document.findFirst({
      where: { id, workspaceId: actor.workspaceId },
      select: { uploadedById: true },
    });
    if (!row) throw new NotFoundException('Document not found');
    if (!canManage(actor, row.uploadedById)) {
      throw new ForbiddenException('Members can only change documents they uploaded');
    }
  }

  private toView(actor: CurrentMembership, { uploadedById, readStartedAt: _, ...row }: DocumentRow) {
    const manageable = canManage(actor, uploadedById);
    return { ...row, canManage: manageable, canRetry: manageable && row.error === READER_UNAVAILABLE };
  }
}
