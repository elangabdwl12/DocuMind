/**
 * Mengukur mutu jawaban dengan Gemini asli pada dokumen demo.
 *
 *   npm run eval -- --model gemini-3.5-flash-lite --label awal
 *
 * Memakai pencarian, perintah, dan pemeriksa sumber yang sama dengan aplikasi, tetapi tidak menyimpan pertanyaan
 * apa pun di workspace. Hasilnya disimpan setelah tiap pertanyaan: jika terputus atau jatahnya habis, jalankan
 * perintah yang sama untuk melanjutkan dari yang belum terjawab.
 */
import 'dotenv/config';
import 'reflect-metadata';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { AiConnectionService } from '../ai/ai-connection.service.js';
import { AiError, Gemini } from '../ai/gemini.js';
import { CitationWriter } from '../ask/citations.js';
import { answerRequest } from '../ask/prompts.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Passage, SearchService } from '../search/search.service.js';
import { CASES, DOCUMENTS, type EvalCase, type PageRef } from './cases.js';
import { CHECKS, passed, type Score, score } from './score.js';

interface Result extends Score {
  id: string;
  answer: string;
  seconds: number;
}

const { values: args } = parseArgs({
  options: {
    model: { type: 'string', default: 'gemini-3.5-flash-lite' },
    label: { type: 'string', default: 'percobaan' },
    workspace: { type: 'string', default: 'harbor-studio' },
    only: { type: 'string' },
    delay: { type: 'string', default: '4' },
  },
});

const prisma = new PrismaService();
const gemini = new Gemini();
gemini.writingModels = [args.model];
const connections = new AiConnectionService(prisma, new SecretBox(), gemini);
const search = new SearchService(prisma, connections, gemini);

const KEY_OF = new Map(Object.entries(DOCUMENTS).map(([key, name]) => [name as string, key]));
const refOf = (p: Passage) => `${KEY_OF.get(p.document.name) ?? p.document.name}:${p.page}` as PageRef;

async function answer(c: EvalCase, workspaceId: string, key: string, docIds: Map<string, string>): Promise<Result> {
  const documentId = c.doc ? docIds.get(DOCUMENTS[c.doc])! : null;
  const always = await Promise.all(
    (c.after?.pages ?? []).map(async (ref) => {
      const [doc, page] = ref.split(':');
      const documentId = docIds.get(DOCUMENTS[doc as keyof typeof DOCUMENTS])!;
      return prisma.chunk.findMany({ where: { documentId, page: Number(page) }, select: { id: true } });
    }),
  );
  const ids = always.flat().map((chunk) => chunk.id);
  const passages = await search.passagesFor(workspaceId, key, c.q, documentId, ids);
  const request = answerRequest(c.q, passages, c.after ? [{ text: c.after.q, answer: c.after.a }] : []);
  const writer = new CitationWriter(passages);
  const start = Date.now();
  for await (const part of gemini.write(key, request, new AbortController().signal)) writer.push(part);
  const seen = request.turns.map((t) => t.text).join('\n');
  const observed = { answer: writer.text.trim(), sent: passages.map(refOf), cited: writer.cited.map(refOf), seen };
  return { id: c.id, answer: observed.answer, seconds: (Date.now() - start) / 1000, ...score(c, observed) };
}

function report(results: Result[]) {
  const share = (rows: Result[], ok: (r: Result) => boolean) => `${rows.filter(ok).length}/${rows.length}`;
  const kinds = [...new Set(CASES.map((c) => c.kind))];
  const row = (name: string, rows: Result[]) =>
    `| ${[name, share(rows, passed), ...CHECKS.map((check) => share(rows, (r) => r[check]))].join(' | ')} |`;
  const byId = new Map(CASES.map((c) => [c.id, c]));
  const times = results.map((r) => r.seconds).sort((a, b) => a - b);
  return [
    `Model ${args.model}, ${results.length} dari ${CASES.length} pertanyaan, waktu tengah ${times[Math.floor(times.length / 2)]?.toFixed(1)} detik`,
    '',
    `| Jenis | Lulus semua | ${CHECKS.join(' | ')} |`,
    `|${' --- |'.repeat(CHECKS.length + 2)}`,
    ...kinds.map((kind) =>
      row(
        kind,
        results.filter((r) => byId.get(r.id)?.kind === kind),
      ),
    ),
    row('Semua', results),
    row(
      'Baru (tidak dipakai menyetel)',
      results.filter((r) => byId.get(r.id)?.fresh),
    ),
    '',
    ...results
      .filter((r) => !passed(r))
      .map((r) => `- ${r.id}: ${r.notes.join('; ')}\n  ${r.answer.replace(/\s+/g, ' ')}`),
  ].join('\n');
}

async function main() {
  const workspace = await prisma.workspace.findFirstOrThrow({ where: { slug: args.workspace } });
  const key = await connections.openKey(workspace.id);
  if (!key) throw new Error('Workspace ini belum terhubung ke Gemini. Hubungkan dulu di Settings.');
  const names = Object.values(DOCUMENTS);
  const docs = await prisma.document.findMany({
    where: { workspaceId: workspace.id, name: { in: names }, status: 'READY' },
    select: { id: true, name: true },
  });
  const docIds = new Map(docs.map((d) => [d.name, d.id]));
  const missing = names.filter((name) => !docIds.has(name));
  if (missing.length) throw new Error(`Dokumen demo ini belum ada: ${missing.join(', ')}`);

  mkdirSync('eval-results', { recursive: true });
  const file = `eval-results/${args.label}-${args.model}.json`;
  const results = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Result[]) : [];
  const only = args.only?.split(',');
  const todo = CASES.filter((c) => (only ? only.includes(c.id) : true) && !results.some((r) => r.id === c.id));
  for (const c of todo) {
    try {
      const result = await answer(c, workspace.id, key, docIds);
      results.push(result);
      writeFileSync(file, JSON.stringify(results, null, 2));
      console.log(`${passed(result) ? 'lulus' : 'GAGAL'}  ${c.id}  ${result.notes.join('; ')}`);
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // Tidak dihitung salah: jalankan lagi nanti untuk mengisinya.
      console.log(`lewat  ${c.id}  ${error.message}`);
    }
    await sleep(Number(args.delay) * 1000);
  }
  console.log(`\n${report(results)}`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
