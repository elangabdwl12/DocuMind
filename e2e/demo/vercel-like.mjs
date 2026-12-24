/**
 * Meniru cara Vercel menjalankan demo online: berkas frontend dengan header dari vercel.json (termasuk CSP),
 * dan semua /api ke fungsi serverless backend. Dengan ini, salah pasang ketahuan sebelum deploy.
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = join(root, 'frontend/dist-demo');
const { default: api } = await import(new URL('../../backend/dist-demo/serverless.js', import.meta.url));
const { headers } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return api(req, res);
  for (const { source, headers: list } of headers) {
    if (!new RegExp(`^${source}$`).test(pathname)) continue;
    // HTTPS wajib di Vercel, tetapi test ini berjalan di http://localhost.
    for (const { key, value } of list) if (key !== 'Strict-Transport-Security') res.setHeader(key, value);
  }
  const path = join(dist, normalize(pathname));
  const file = await readFile(path).catch(() => null);
  res.setHeader('Content-Type', (file && TYPES[extname(path)]) ?? (file ? 'application/octet-stream' : 'text/html'));
  res.end(file ?? (await readFile(join(dist, 'index.html'))));
}).listen(Number(process.env.PORT));
