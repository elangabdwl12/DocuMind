import type { Prisma } from '../generated/prisma/client.js';

/**
 * Riwayat tanya jawab contoh, agar dashboard demo tidak kosong. Jawabannya ditulis tangan dari isi PDF contoh.
 * source: awal kalimat di dokumen. Kosong = tidak ada di dokumen, dan jawabannya mengatakan itu.
 */
const QUESTIONS: { daysAgo: number; user: number; text: string; answer: string; source?: string }[] = [
  { daysAgo: 13, user: 2, text: 'How long is the trial period?', answer: 'The trial period lasts three months [1].', source: 'The trial period lasts three months' },
  { daysAgo: 12, user: 3, text: 'Which day is the shared office day?', answer: 'Tuesday is the shared office day for all teams [1].', source: 'Tuesday is the shared office day' },
  { daysAgo: 12, user: 3, text: 'What is the wifi password?', answer: 'The documents do not contain the wifi password.' },
  { daysAgo: 9, user: 2, text: 'How long does a client have to review our work?', answer: 'The client has 10 working days. Without a response in that time, the work is accepted [1].', source: 'The Client has 10 working days' },
  { daysAgo: 8, user: 2, text: 'Who owns the sketches we did not use?', answer: 'The Agency keeps the rights to sketches and ideas that were not chosen [1].', source: 'The Client owns the final work' },
  { daysAgo: 8, user: 3, text: 'How many days of paid leave do I have?', answer: 'You have 14 days of paid leave each calendar year, and public holidays come on top of that [1].', source: 'Every employee has 14 days' },
  { daysAgo: 7, user: 2, text: 'When do clients have to pay?', answer: 'Within 30 days of the invoice date [1].', source: 'The Client pays each invoice' },
  { daysAgo: 6, user: 3, text: 'What is the budget for a home desk?', answer: 'There is a one-time budget of $400 for a home desk, chair, or screen [1].', source: 'We pay a one-time budget of $400' },
  { daysAgo: 5, user: 2, text: 'How much did we spend on freelancers in Q3?', answer: 'Freelancers cost $17,800 in the third quarter [1].', source: 'Total costs were $154,700' },
  { daysAgo: 5, user: 2, text: 'Are dogs allowed in the office?', answer: 'The documents do not say anything about dogs or other pets.' },
  { daysAgo: 4, user: 3, text: 'How many days can I work from another country?', answer: 'Up to 20 working days a year. Ask at least four weeks ahead [1].', source: 'Working from another country' },
  { daysAgo: 4, user: 2, text: 'What interest do we charge on late payments?', answer: 'Late payments carry interest of 1% a month [1].', source: 'Late payments carry interest' },
  { daysAgo: 2, user: 2, text: 'How fast must we report damage to the insurer?', answer: 'Within 7 days [1].', source: 'Damage must be reported to the insurer' },
  { daysAgo: 2, user: 3, text: 'When do I need a note from a doctor?', answer: 'From the fourth day of sick leave [1].', source: 'If you are sick, tell your team lead' },
  { daysAgo: 1, user: 2, text: 'Can we end the office lease early?', answer: 'Yes, after the first 12 months and with 60 days’ written notice. A fee of one month’s rent is due [1].', source: 'The Tenant may end this lease early' },
]; // prettier-ignore

/** Waktunya mundur beberapa jam dari now, jadi tidak pernah di masa depan. */
export async function seedDemoQuestions(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  userIds: string[],
  now: Date,
) {
  await tx.question.deleteMany({ where: { workspaceId, sessionId: null } });
  const chunks = await tx.chunk.findMany({ where: { workspaceId }, select: { id: true, text: true } });
  for (const { daysAgo, user, text, answer, source } of QUESTIONS) {
    const chunk = source && chunks.find((c) => c.text.includes(source));
    if (source && !chunk) throw new Error(`Sumber pertanyaan demo tidak ditemukan: ${source}`);
    await tx.question.create({
      data: {
        workspaceId,
        userId: userIds[user],
        text,
        answer,
        createdAt: new Date(now.getTime() - daysAgo * 24 * 60 * 60_000),
        citations: chunk ? { create: { number: 1, chunkId: chunk.id } } : undefined,
      },
    });
  }
}
