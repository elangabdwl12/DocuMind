import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto.js';

export const BCRYPT_ROUNDS = 10;

/**
 * Hash pengganti untuk email yang tidak terdaftar. bcrypt tetap dijalankan agar waktu respons
 * login sama untuk email terdaftar maupun tidak (mencegah penyerang menebak email dari kecepatan respons).
 */
const DUMMY_HASH = bcrypt.hashSync('documind-dummy-password', BCRYPT_ROUNDS);

const profileSelect = { id: true, name: true, email: true, avatarUrl: true, createdAt: true } as const;

/** Dibulatkan ke detik karena `iat` di JWT juga dalam detik; token baru di detik yang sama tetap sah. */
export function passwordChangedNow() {
  return new Date(Math.floor(Date.now() / 1000) * 1000);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (exists) throw new ConflictException('This email is already registered. Sign in instead');

    const user = await this.prisma.user.create({
      data: { name: dto.name, email: dto.email, passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS) },
      select: profileSelect,
    });
    return { accessToken: await this.signToken(user.id), user };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const match = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    // Pesan sama untuk semua kegagalan agar tidak membocorkan email mana yang terdaftar.
    if (!user || !user.isActive || !match) throw new UnauthorizedException('Incorrect email or password');

    return {
      accessToken: await this.signToken(user.id),
      user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, createdAt: user.createdAt },
    };
  }

  /** sid membedakan tiap kali masuk. Dipakai demo online, tempat banyak pengunjung berbagi satu akun. */
  signToken(userId: string) {
    return this.jwt.signAsync({ sub: userId, sid: randomUUID() });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: profileSelect });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  /**
   * Password lama wajib benar. passwordChangedAt diperbarui sehingga semua token lama
   * (sesi di perangkat lain) ditolak AuthGuard. Mengembalikan token baru untuk sesi saat ini.
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current one');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS),
        passwordChangedAt: passwordChangedNow(),
      },
    });
    return this.signToken(userId);
  }
}
