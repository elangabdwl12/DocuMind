import { BadRequestException, Injectable } from '@nestjs/common';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AiError, Gemini } from './gemini.js';

/** Kunci Gemini tiap workspace. Kuncinya hanya dibuka di server, tepat sebelum dipakai. */
@Injectable()
export class AiConnectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly box: SecretBox,
    private readonly gemini: Gemini,
  ) {}

  /** null = workspace ini belum menghubungkan Gemini. */
  async openKey(workspaceId: string) {
    const row = await this.prisma.aiConnection.findUnique({ where: { workspaceId }, select: { secret: true } });
    if (!row) return null;
    try {
      return this.box.open(row.secret, workspaceId);
    } catch {
      // ENCRYPTION_KEY di server berganti.
      throw new AiError('The saved Gemini key can no longer be opened. Enter it again');
    }
  }

  async status(workspaceId: string) {
    const [connection, [passages]] = await Promise.all([
      this.prisma.aiConnection.findUnique({
        where: { workspaceId },
        select: { hint: true, error: true, createdAt: true, connectedBy: { select: { id: true, name: true } } },
      }),
      this.prisma.$queryRaw<{ total: number; ready: number }[]>`
        SELECT count(*)::int AS total, count(embedding)::int AS ready FROM "Chunk" WHERE "workspaceId" = ${workspaceId}`,
    ]);
    return { connection, passages };
  }

  /** Kuncinya dicoba dulu, jadi yang tersimpan pasti pernah berfungsi. */
  async connect({ workspaceId, userId }: CurrentMembership, key: string) {
    try {
      await this.gemini.embed(key, ['DocuMind']);
    } catch (error) {
      if (error instanceof AiError) throw new BadRequestException(error.message);
      throw error;
    }
    const data = {
      secret: this.box.seal(key, workspaceId),
      hint: key.slice(-4),
      error: null,
      errorAt: null,
      connectedById: userId,
      createdAt: new Date(),
    };
    await this.prisma.aiConnection.upsert({ where: { workspaceId }, create: { workspaceId, ...data }, update: data });
  }

  /** Vektor yang sudah dihitung tetap disimpan, jadi menghubungkan lagi tidak mengulang dari awal. */
  async disconnect(workspaceId: string) {
    await this.prisma.aiConnection.deleteMany({ where: { workspaceId } });
  }
}
