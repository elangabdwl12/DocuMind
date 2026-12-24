import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import type { Question } from '@/lib/types';
import { chunks, lease, mockApi, renderApp, signedIn } from '@/test/utils';

vi.mock('@/features/reader/pdf-view', () => ({
  PdfView: ({ highlight }: { highlight: { id: string } | null }) => <p>PDF sorot {highlight?.id ?? '-'}</p>,
}));

const connection = { hint: '7890', error: null, createdAt: '2026-12-23', connectedBy: null };
const connected = { ...signedIn, 'GET /workspaces/w1/ai': { body: { connection, passages: { total: 2, ready: 2 } } } };
const source = { number: 1, chunkId: 'c2', page: 4, text: chunks[1].text, document: { id: 'd1', name: lease.name } };
const answered: Question = {
  id: 'q1',
  text: 'Can we leave early?',
  answer: 'Yes, with notice [1].',
  createdAt: '2026-12-23',
  sources: [source],
};

/** mockApi hanya menjawab JSON utuh, jadi jawaban bertahap dilayani di sini. */
function mockStream(events: object[], routes: Parameters<typeof mockApi>[0]) {
  const plain = mockApi(routes);
  const asked: unknown[] = [];
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (init?.method !== 'POST' || !url.endsWith('/questions')) return plain(url, init);
    asked.push(JSON.parse(init.body as string));
    return Promise.resolve(new Response(events.map((e) => `${JSON.stringify(e)}\n`).join('')));
  });
  return asked;
}

describe('Tanya jawab', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pertanyaan dari dashboard dijawab sekali, dengan nomor yang membuka sumbernya', async () => {
    const asked = mockStream(
      [
        { type: 'text', text: 'Yes, with notice ' },
        { type: 'source', source },
        { type: 'text', text: '[1].' },
        { type: 'done', question: answered },
      ],
      { ...connected, 'GET /workspaces/w1/questions': { body: [] } },
    );
    renderApp(<App />);
    await userEvent.type(await screen.findByLabelText('Ask about any document'), 'Can we leave early?{Enter}');
    const cite = await screen.findByRole('link', { name: 'Source 1: Office lease agreement, page 4' });
    expect(cite).toHaveAttribute('href', '/documents/d1?passage=c2');
    const sources = await screen.findByRole('list', { name: 'Sources' });
    expect(within(sources).getByText(/The Tenant may end/)).toBeInTheDocument();
    expect(asked).toEqual([{ text: 'Can we leave early?' }]);
  });

  it('jawaban yang gagal menjelaskan alasannya dan mengembalikan pertanyaannya', async () => {
    mockStream(
      [
        { type: 'text', text: 'Yes' },
        { type: 'error', message: 'Gemini did not answer' },
      ],
      { ...connected, 'GET /workspaces/w1/questions': { body: [] } },
    );
    renderApp(<App />, { route: '/ask' });
    const field = await screen.findByLabelText('Ask about any document');
    await userEvent.type(field, 'Can we leave?{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Gemini did not answer');
    await waitFor(() => expect(field).toHaveValue('Can we leave?'));
  });

  it('jawaban tanpa sumber ditandai, dan percakapan bisa dihapus', async () => {
    mockApi({
      ...connected,
      'GET /workspaces/w1/questions': { body: [{ ...answered, answer: 'Not mentioned.', sources: [] }] },
      'DELETE /workspaces/w1/questions': { status: 204 },
    });
    renderApp(<App />, { route: '/ask' });
    expect(await screen.findByText('This answer has no source in your documents.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear conversation' }));
    expect(await screen.findByText('What do you want to know?')).toBeInTheDocument();
  });

  it('tanpa Gemini, halaman ini menunjukkan cara menghubungkannya', async () => {
    mockApi(signedIn);
    renderApp(<App />, { route: '/ask' });
    expect(await screen.findByRole('link', { name: 'Open settings' })).toHaveAttribute('href', '/settings');
  });
});

describe('Ringkasan di ruang baca', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('dibuat saat diminta, dan faktanya menyorot kalimat asalnya', async () => {
    const summary = {
      lang: 'en',
      text: 'A three-year lease.',
      facts: [{ label: 'Leave early', value: '60 days', chunkId: 'c2', page: 4 }],
      questions: ['How much is the rent?'],
    };
    const asked = mockStream([{ type: 'done', question: answered }], {
      ...connected,
      'GET /workspaces/w1/documents/d1': { body: { ...lease, summary: null, chunks } },
      'GET /workspaces/w1/questions': { body: [] },
      'POST /workspaces/w1/documents/d1/summary': { body: summary },
    });
    renderApp(<App />, { route: '/documents/d1' });
    await userEvent.click(await screen.findByRole('button', { name: 'Summarize' }));
    expect(await screen.findByText('A three-year lease.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Leave early, page 4' }));
    expect(await screen.findByText('PDF sorot c2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'How much is the rent?' }));
    expect(await screen.findByText('Can we leave early?')).toBeInTheDocument();
    expect(asked).toEqual([{ text: 'How much is the rent?', documentId: 'd1' }]);
  });
});
