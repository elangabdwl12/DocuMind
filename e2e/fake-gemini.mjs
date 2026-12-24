/**
 * Pengganti Gemini untuk test: gratis, tanpa internet, dan jawabannya selalu sama.
 * Vektornya dihitung dari kelompok kata yang artinya mirip, jadi "stop renting" dekat dengan "end this lease".
 */
import { createServer } from 'node:http';

const { PORT, FAKE_KEY } = process.env;
const DIMENSIONS = 768;
const CONCEPTS = [
  ['lease', 'rent', 'tenant', 'landlord'],
  ['end', 'stop', 'cancel', 'terminate', 'early'],
  ['laptop', 'computer', 'equipment'],
  ['sick', 'ill', 'doctor'],
  ['insur', 'claim', 'damage'],
  ['salar', 'pay', 'invoice'],
];

function embed(text) {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const vector = Array(DIMENSIONS).fill(0);
  CONCEPTS.forEach((group, i) => {
    vector[i] = words.filter((w) => group.some((g) => w.startsWith(g))).length;
  });
  // Teks tanpa satu pun konsep mendapat arah sendiri, jadi tidak mirip dengan apa pun.
  if (vector.every((v) => v === 0)) vector[DIMENSIONS - 1] = 1;
  return vector;
}

/** Potongan "[3] Nama dokumen, page 4\n..." yang vektornya paling dekat dengan pertanyaan. */
function closest(prompt, question) {
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const cosine = (a, b) => dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
  const target = embed(question);
  return prompt
    .split(/\n\n(?=\[\d+\] )/)
    .map((text) => ({ number: /\[(\d+)\]/.exec(text)[1], text, score: cosine(embed(text), target) }))
    .sort((a, b) => b.score - a.score)[0];
}

function answer({ contents }) {
  const [passages, rest] = contents.at(-1).parts[0].text.replace('Documents:\n\n', '').split('\n\nQuestion: ');
  const [question] = rest.split('\n\n('); // tanpa pengingat di belakangnya
  const best = closest(passages, question);
  // Pertanyaan tanpa konsep yang dikenal tidak punya jawaban di dokumen mana pun.
  if (embed(question)[DIMENSIONS - 1] === 1 || best.score < 0.5) return 'I could not find this in your documents.';
  // Nomor 999 tidak pernah dikirim: DocuMind harus membuangnya.
  return `Yes, the document covers this [${best.number}][999]. Earlier questions: ${(contents.length - 1) / 2}.`;
}

const SUMMARY = {
  summary: 'A short summary from the test service.',
  facts: [
    { label: 'First passage', value: 'Page 1', passage: 1 },
    { label: 'Made up', value: 'Nowhere', passage: 999 },
  ],
  questions: ['How do we end this lease?'],
};
const reply = (text, finishReason) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason }] });

createServer((req, res) => {
  let body = '';
  req.on('data', (part) => (body += part));
  req.on('end', () => {
    const send = (status, json) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    };
    if (req.method === 'GET') return send(200, { status: 'ok' });
    if (req.headers['x-goog-api-key'] !== FAKE_KEY) return send(400, { error: { message: 'API key not valid.' } });
    const request = JSON.parse(body);
    if (req.url.includes(':generateContent')) return send(200, reply(JSON.stringify(SUMMARY), 'STOP'));
    if (req.url.includes(':streamGenerateContent')) {
      // Dikirim sepotong demi sepotong, agar penanda sumber ikut terpotong di tengah.
      const parts = answer(request).match(/[^]{1,9}/g);
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const next = () => {
        const text = parts.shift();
        res.write(`data: ${JSON.stringify(reply(text, parts.length ? undefined : 'STOP'))}\r\n\r\n`);
        if (parts.length) setTimeout(next, 40);
        else res.end();
      };
      return next();
    }
    send(200, { embeddings: request.requests.map((r) => ({ values: embed(r.content.parts[0].text) })) });
  });
}).listen(Number(PORT));
