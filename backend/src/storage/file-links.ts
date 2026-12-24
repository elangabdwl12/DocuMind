import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

interface FileRef {
  workspaceId: string;
  documentId: string;
}

/**
 * Tautan sementara ke satu PDF, untuk layanan pembaca yang tidak punya akun.
 * Kuncinya dibedakan dari token login, jadi tautan berkas tidak bisa dipakai untuk masuk, dan sebaliknya.
 */
@Injectable()
export class FileLinks {
  private readonly secret = `${process.env.JWT_SECRET}:file`;

  constructor(private readonly jwt: JwtService) {}

  async create({ workspaceId, documentId }: FileRef) {
    const token = await this.jwt.signAsync({ workspaceId, documentId }, { secret: this.secret, expiresIn: '5m' });
    const base = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3003}`;
    return `${base}/api/files/${token}`;
  }

  /** null jika tautan tidak sah atau kedaluwarsa. */
  async verify(token: string): Promise<FileRef | null> {
    return this.jwt.verifyAsync<FileRef & object>(token, { secret: this.secret }).catch(() => null);
  }
}
