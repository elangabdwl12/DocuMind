/** Menyalakan pembaca PDF, backend, dan frontend sekaligus: node dev.mjs. Hentikan dengan Ctrl+C. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const python = windows ? '.venv\\Scripts\\python.exe' : '.venv/bin/python';
const services = {
  reader: `${python} -m uvicorn app.main:app --port 8003 --env-file .env`,
  backend: 'npm run start:dev',
  frontend: 'npm run dev',
};

const dirOf = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));
for (const [dir, needed] of [
  ['reader', '.env'],
  ['reader', '.venv'],
  ['backend', '.env'],
]) {
  if (!existsSync(`${dirOf(dir)}/${needed}`)) {
    console.error(`${dir}/${needed} belum ada. Ikuti langkah "Run it locally" di README.md dulu.`);
    process.exit(1);
  }
}

for (const [name, command] of Object.entries(services)) {
  const child = spawn(command, { cwd: dirOf(name), shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => {
      for (const line of text.split('\n')) if (line.trim()) console.log(`[${name}] ${line}`);
    });
  }
  child.on('exit', (code) => console.log(`[${name}] berhenti (kode ${code})`));
}
