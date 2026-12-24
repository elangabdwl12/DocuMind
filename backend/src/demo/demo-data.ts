import * as bcrypt from 'bcryptjs';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { SecretBox } from '../common/crypto/secret-box.js';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';
import { type ReadChunk, REASONS } from '../documents/reader-client.js';
import { Prisma, type PrismaClient, type WorkspaceRole } from '../generated/prisma/client.js';
import { FileStorage } from '../storage/file-storage.js';
import { DEMO_CONTENTS, demoFile, demoId } from './demo-files.js';
import { seedDemoQuestions } from './demo-questions.js';

export const DEMO_PASSWORD = 'demo1234';

export const DEMO_WORKSPACE_SLUG = 'harbor-studio';

export const DEMO_USERS: { name: string; email: string; role: WorkspaceRole }[] = [
  { name: 'Maya Hartono', email: 'maya@harbor.test', role: 'OWNER' },
  { name: 'Dewi Lestari', email: 'dewi@harbor.test', role: 'ADMIN' },
  { name: 'Raka Pratama', email: 'raka@harbor.test', role: 'MEMBER' },
  { name: 'Noah Becker', email: 'noah@harbor.test', role: 'MEMBER' },
];

const HOUR = 60 * 60 * 1000;
/** Database Neon bisa butuh beberapa detik untuk bangun. */
const TRANSACTION = { maxWait: 15_000, timeout: 60_000 };

interface DemoDocument {
  name: string;
  file: string;
  folder: string;
  tags: string[];
  uploader: number; // urutan di DEMO_USERS
  hoursAgo: number;
}

export const DEMO_DOCUMENTS: DemoDocument[] = [
  { name: 'Office lease agreement', file: 'office-lease-agreement', folder: 'Contracts', tags: ['Office', 'Signed'], uploader: 0, hoursAgo: 5 },
  { name: 'Employee handbook 2026', file: 'employee-handbook-2026', folder: 'People', tags: ['Policy'], uploader: 1, hoursAgo: 52 },
  { name: 'Master services agreement', file: 'master-services-agreement', folder: 'Contracts', tags: ['Clients', 'Signed'], uploader: 2, hoursAgo: 98 },
  { name: 'Q3 financial report', file: 'q3-financial-report', folder: 'Finance', tags: ['2026'], uploader: 1, hoursAgo: 170 },
  { name: 'Business insurance policy', file: 'business-insurance-policy', folder: 'Finance', tags: ['Office', 'Policy'], uploader: 0, hoursAgo: 243 },
  { name: 'New starter guide', file: 'new-starter-guide', folder: 'People', tags: ['Onboarding'], uploader: 3, hoursAgo: 265 },
  { name: 'Supplier invoice scan', file: 'supplier-invoice-scan', folder: 'Finance', tags: [], uploader: 2, hoursAgo: 290 },
]; // prettier-ignore

/**
 * Mengisi akun, workspace, folder, dan dokumen demo. Aman dijalankan berulang: dokumen lain di workspace demo dihapus,
 * dan dokumen contoh dikembalikan tanpa mengganti id atau vektornya. Workspace lain tidak disentuh.
 */
export async function seedDemoData(prisma: PrismaClient, now = new Date()) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const storage = new FileStorage();
  const contents = JSON.parse(await readFile(DEMO_CONTENTS, 'utf8')) as Record<
    string,
    { pageCount: number; chunks: ReadChunk[] }
  >;

  return prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.upsert({
      where: { slug: DEMO_WORKSPACE_SLUG },
      create: { slug: DEMO_WORKSPACE_SLUG, name: 'Harbor Studio' },
      update: { name: 'Harbor Studio' },
    });
    const workspaceId = workspace.id;

    const userIds: string[] = [];
    for (const { name, email, role } of DEMO_USERS) {
      const user = await tx.user.upsert({
        where: { email },
        create: { name, email, passwordHash },
        update: { name, passwordHash, isActive: true },
      });
      await tx.membership.upsert({
        where: { workspaceId_userId: { workspaceId, userId: user.id } },
        create: { workspaceId, userId: user.id, role },
        update: { role },
      });
      userIds.push(user.id);
    }

    const samples = { in: DEMO_DOCUMENTS.map((d) => demoId(d.file)) };
    const others = { workspaceId, NOT: { id: samples } };
    if (isDemoMode() && (await tx.document.count({ where: others }))) {
      // Tanda bahwa DEMO_MODE dinyalakan di database yang dipakai orang sungguhan.
      throw new Error('Workspace demo berisi dokumen lain. Demo online harus memakai database tersendiri');
    }
    await tx.document.deleteMany({ where: others });
    const folderNames = [...new Set(DEMO_DOCUMENTS.map((d) => d.folder))];
    await tx.folder.deleteMany({ where: { workspaceId, id: { notIn: folderNames.map(demoId) } } });
    for (const name of folderNames) {
      const folder = { workspaceId, name, createdById: userIds[0] };
      await tx.folder.upsert({ where: { id: demoId(name) }, create: { id: demoId(name), ...folder }, update: folder });
    }
    if (!isDemoMode()) await storage.removeWorkspace(workspaceId);
    for (const demo of DEMO_DOCUMENTS) {
      const id = demoId(demo.file);
      const pdf = await readFile(demoFile(id));
      const { pageCount, chunks } = contents[demo.file];
      const document = {
        workspaceId,
        folderId: demoId(demo.folder),
        name: demo.name,
        tags: demo.tags,
        status: chunks.length ? ('READY' as const) : ('FAILED' as const),
        error: chunks.length ? null : REASONS.no_text,
        sizeBytes: pdf.length,
        pageCount,
        uploadedById: userIds[demo.uploader],
        createdAt: new Date(now.getTime() - demo.hoursAgo * HOUR),
      };
      await tx.document.upsert({ where: { id }, create: { id, ...document }, update: document });

      // Potongan yang sama dibiarkan, agar vektornya tidak perlu dihitung ulang oleh Gemini.
      const old = await tx.chunk.findMany({
        where: { documentId: id },
        orderBy: { position: 'asc' },
        select: { page: true, text: true, rects: true },
      });
      if (!isDeepStrictEqual(old, chunks)) {
        await tx.document.update({ where: { id }, data: { summary: Prisma.DbNull } });
        await tx.chunk.deleteMany({ where: { documentId: id } });
        await tx.chunk.createMany({
          data: chunks.map((chunk, position) => ({ ...chunk, position, workspaceId, documentId: id })),
        });
      }
      if (!isDemoMode()) await storage.save(workspaceId, id, pdf);
    }
    await seedDemoQuestions(tx, workspaceId, userIds, now);
    if (isDemoMode()) await connectDemoGemini(tx, workspaceId, userIds[0]);
    return workspace;
  }, TRANSACTION);
}

/** Demo online: kuncinya milik pemilik demo dan datang dari pengaturan server, bukan dari halaman Pengaturan. */
async function connectDemoGemini(tx: Prisma.TransactionClient, workspaceId: string, connectedById: string) {
  const key = process.env.DEMO_GEMINI_KEY?.trim();
  await tx.aiConnection.deleteMany({ where: { workspaceId } });
  if (!key) return;
  const secret = new SecretBox().seal(key, workspaceId);
  await tx.aiConnection.create({ data: { workspaceId, connectedById, secret, hint: 'demo' } });
}
