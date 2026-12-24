import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * PrismaService = "pintu" ke database.
 * Class ini mewarisi PrismaClient, sehingga service lain cukup menulis
 * `this.prisma.document.findMany()` untuk mengambil data.
 *
 * Prisma 7 memakai "driver adapter": koneksi ke PostgreSQL dilakukan
 * oleh library `pg` lewat PrismaPg.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
