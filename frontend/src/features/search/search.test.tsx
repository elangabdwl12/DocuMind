import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import type { AiStatus, SearchResults } from '@/lib/types';
import { harbor, mockApi, renderApp, signedIn } from '@/test/utils';

const connected: AiStatus = {
  connection: { hint: '7890', error: null, createdAt: '2026-12-23', connectedBy: { id: 'u1', name: 'Maya Hartono' } },
  passages: { total: 2, ready: 2 },
};
const off: AiStatus = { connection: null, passages: { total: 2, ready: 0 } };
const found: SearchResults = {
  words: ['end', 'early'],
  notice: null,
  results: [
    {
      id: 'c2',
      page: 4,
      text: 'The Tenant may end this lease early.',
      match: 'both',
      document: { id: 'd1', name: 'Office lease agreement' },
    },
  ],
};

describe('SearchPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mencari dari kolom, menandai katanya, dan menautkan ke kalimat di halamannya', async () => {
    const fetchMock = mockApi({
      ...signedIn,
      'GET /workspaces/w1/ai': { body: connected },
      'GET /workspaces/w1/search': { body: found },
    });
    renderApp(<App />, { route: '/search' });
    await userEvent.type(await screen.findByLabelText('Search inside documents'), 'end early{Enter}');
    const link = await screen.findByRole('link', { name: /Office lease agreement, page 4/ });
    expect(link).toHaveAttribute('href', '/documents/d1?passage=c2');
    expect([...link.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['end', 'early']);

    await userEvent.click(screen.getByRole('button', { name: 'Exact words only' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('search?q=end+early&mode=words'))).toBe(true),
    );
  });

  it('menjelaskan saat hanya kata yang dicari, dan menawarkan pencarian makna saat kosong', async () => {
    const empty = { ...found, results: [] };
    mockApi({
      ...signedIn,
      'GET /workspaces/w1/ai': { body: connected },
      'GET /workspaces/w1/search': { body: { ...empty, notice: 'Gemini did not answer' } },
    });
    renderApp(<App />, { route: '/search?q=batal&mode=words' });
    expect(await screen.findByText(/Gemini did not answer/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Search by meaning' }));
    expect(await screen.findByRole('button', { name: 'Words and meaning', pressed: true })).toBeInTheDocument();
  });

  it('tanpa koneksi AI, anggota biasa diberi tahu siapa yang bisa menyalakannya', async () => {
    mockApi({
      ...signedIn,
      'GET /workspaces': { body: [harbor('MEMBER')] },
      'GET /workspaces/w1/ai': { body: off },
    });
    renderApp(<App />, { route: '/search' });
    expect(await screen.findByText(/An Owner or Admin can turn on/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Exact words only' })).not.toBeInTheDocument();
  });
});

describe('AiCard', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('menampilkan penolakan kunci, lalu menghubungkan dan mengosongkan kolomnya', async () => {
    let status = 400;
    let ai = off;
    mockApi({
      ...signedIn,
      'GET /workspaces/w1/ai': () => ({ body: ai }),
      'PUT /workspaces/w1/ai': () => {
        if (status === 200) ai = connected;
        return { status, body: { message: 'Gemini does not accept this API key' } };
      },
    });
    renderApp(<App />, { route: '/settings' });
    await userEvent.type(await screen.findByLabelText('Gemini API key'), 'AIzaContohKunci1234567890');
    await userEvent.click(screen.getByRole('button', { name: 'Connect Gemini' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Gemini does not accept this API key');
    status = 200;
    await userEvent.click(screen.getByRole('button', { name: 'Connect Gemini' }));
    expect(await screen.findByText('Key ending in 7890')).toBeInTheDocument();
    expect(screen.getByLabelText('Replace the Gemini API key')).toHaveValue('');
  });

  it('anggota biasa hanya melihat statusnya', async () => {
    mockApi({
      ...signedIn,
      'GET /workspaces': { body: [harbor('MEMBER')] },
      'GET /workspaces/w1/ai': { body: connected },
    });
    renderApp(<App />, { route: '/settings' });
    expect(await screen.findByText('Key ending in 7890')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Gemini API key/)).not.toBeInTheDocument();
  });
});
