import { fileURLToPath } from 'node:url';

/** PDF contoh dan hasil bacaannya, dibuat oleh reader/scripts/build_demo.py. */
const at = (name: string) => fileURLToPath(new URL(`../../demo/${name}`, import.meta.url));
export const DEMO_CONTENTS = at('contents.json');

/** Id data contoh selalu sama, jadi tautan dan vektornya tetap berlaku setelah data dikembalikan ke awal. */
export const demoId = (name: string) => `demo-${name.toLowerCase()}`;

/** Letak PDF dari id dokumennya. Pola yang ketat mencegah id seperti "../.env" keluar dari folder contoh. */
export function demoFile(id: string) {
  const [, name] = /^demo-([a-z0-9-]+)$/.exec(id) ?? [];
  if (!name) throw Object.assign(new Error('Not a sample document'), { code: 'ENOENT' });
  return at(`${name}.pdf`);
}
