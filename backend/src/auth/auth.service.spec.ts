import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

vi.mock('bcryptjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('bcryptjs')>();
  return {
    ...actual,
    compare: vi.fn((s: string, h: string) => actual.compare(s, h)),
    hash: vi.fn((s: string, r: number) => actual.hash(s, r)),
  };
});

function setup() {
  const prisma = {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  };
  const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
  const service = new AuthService(prisma as unknown as PrismaService, jwt as unknown as JwtService);
  return { prisma, jwt, service };
}

const passwordHash = bcrypt.hashSync('rahasia123', 4);
const activeUser = {
  id: 'u1',
  name: 'Rina',
  email: 'rina@harbor.test',
  passwordHash,
  isActive: true,
  avatarUrl: null,
  createdAt: new Date(),
};

describe('AuthService', () => {
  beforeEach(() => {
    vi.mocked(bcrypt.compare).mockClear();
  });

  describe('login', () => {
    it('mengembalikan token dan profil tanpa passwordHash saat password benar', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue(activeUser);
      const result = await service.login({ email: activeUser.email, password: 'rahasia123' });
      expect(result.accessToken).toBe('signed-token');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('menolak password salah dengan pesan umum', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue(activeUser);
      await expect(service.login({ email: activeUser.email, password: 'salah999' })).rejects.toThrow(
        new UnauthorizedException('Incorrect email or password'),
      );
    });

    it('tetap menjalankan bcrypt untuk email yang tidak terdaftar (anti user enumeration)', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.login({ email: 'x@harbor.test', password: 'apasaja1' })).rejects.toThrow(
        'Incorrect email or password',
      );
      expect(bcrypt.compare).toHaveBeenCalledTimes(1);
    });

    it('menolak akun nonaktif walaupun password benar', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue({ ...activeUser, isActive: false });
      await expect(service.login({ email: activeUser.email, password: 'rahasia123' })).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('register', () => {
    it('menolak email yang sudah terdaftar', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(service.register({ name: 'Rina', email: activeUser.email, password: 'rahasia123' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('menyimpan password dalam bentuk hash bcrypt', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ id: 'u2', name: 'Baru', email: 'baru@test.id' });
      await service.register({ name: 'Baru', email: 'baru@test.id', password: 'rahasia123' });
      const saved = prisma.user.create.mock.calls[0][0].data.passwordHash as string;
      expect(saved).not.toBe('rahasia123');
      expect(await bcrypt.compare('rahasia123', saved)).toBe(true);
    });
  });

  describe('changePassword', () => {
    it('menolak password lama yang salah', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue(activeUser);
      await expect(
        service.changePassword('u1', { currentPassword: 'salah999', newPassword: 'baru12345' }),
      ).rejects.toThrow(new BadRequestException('Current password is incorrect'));
    });

    it('mengisi passwordChangedAt (dibulatkan ke detik) dan mengembalikan token baru', async () => {
      const { prisma, service } = setup();
      prisma.user.findUnique.mockResolvedValue(activeUser);
      const token = await service.changePassword('u1', { currentPassword: 'rahasia123', newPassword: 'baru12345' });
      const data = prisma.user.update.mock.calls[0][0].data as { passwordChangedAt: Date };
      expect(data.passwordChangedAt.getMilliseconds()).toBe(0);
      expect(token).toBe('signed-token');
    });
  });
});
