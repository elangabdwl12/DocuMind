import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { canManage } from '../common/can-manage.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const folderSelect = {
  id: true,
  name: true,
  createdById: true,
  _count: { select: { documents: true } },
} as const satisfies Prisma.FolderSelect;

type FolderRow = Prisma.FolderGetPayload<{ select: typeof folderSelect }>;

/** Rem agar satu akun tidak bisa memenuhi database. */
const MAX_FOLDERS = 100;

/** Setiap query menyertakan workspaceId, jadi id milik workspace lain selalu dijawab 404. */
@Injectable()
export class FoldersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: CurrentMembership) {
    const rows = await this.prisma.folder.findMany({
      where: { workspaceId: actor.workspaceId },
      orderBy: { name: 'asc' },
      select: folderSelect,
    });
    return rows.map((row) => this.toView(actor, row));
  }

  async create(actor: CurrentMembership, name: string) {
    const { workspaceId, userId } = actor;
    if ((await this.prisma.folder.count({ where: { workspaceId } })) >= MAX_FOLDERS) {
      throw new ConflictException('This workspace already has 100 folders. Delete one first');
    }
    await this.assertNameFree(workspaceId, name);
    const row = await this.prisma.folder.create({
      data: { workspaceId, createdById: userId, name },
      select: folderSelect,
    });
    return this.toView(actor, row);
  }

  async rename(actor: CurrentMembership, id: string, name: string) {
    await this.findManageable(actor, id);
    await this.assertNameFree(actor.workspaceId, name, id);
    const row = await this.prisma.folder.update({
      where: { id, workspaceId: actor.workspaceId },
      data: { name },
      select: folderSelect,
    });
    return this.toView(actor, row);
  }

  /** Dokumen di dalamnya tidak ikut terhapus: database mengosongkan folderId-nya (onDelete: SetNull). */
  async remove(actor: CurrentMembership, id: string) {
    await this.findManageable(actor, id);
    await this.prisma.folder.delete({ where: { id, workspaceId: actor.workspaceId } });
  }

  /** "contracts" dan "Contracts" dianggap sama, agar tidak ada dua folder yang membingungkan. */
  private async assertNameFree(workspaceId: string, name: string, exceptId?: string) {
    const taken = await this.prisma.folder.findFirst({
      where: { workspaceId, id: { not: exceptId }, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (taken) throw new ConflictException('A folder with this name already exists');
  }

  private async findManageable(actor: CurrentMembership, id: string) {
    const row = await this.prisma.folder.findFirst({
      where: { id, workspaceId: actor.workspaceId },
      select: { createdById: true },
    });
    if (!row) throw new NotFoundException('Folder not found');
    if (!canManage(actor, row.createdById)) {
      throw new ForbiddenException('Members can only change folders they created');
    }
  }

  private toView(actor: CurrentMembership, { _count, createdById, ...row }: FolderRow) {
    return { ...row, documentCount: _count.documents, canManage: canManage(actor, createdById) };
  }
}
