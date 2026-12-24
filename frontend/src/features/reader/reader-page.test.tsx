import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import type { Chunk } from '@/lib/types';
import { chunks, lease, mockApi, renderApp, scan, signedIn } from '@/test/utils';

// PDF.js butuh canvas dan worker, yang tidak ada di jsdom. Tampilannya diuji di browser sungguhan (folder e2e).
vi.mock('./pdf-view', () => ({
  PdfView: ({ url, highlight }: { url: string; highlight: Chunk | null }) => (
    <p>
      PDF {url} sorot {highlight?.id ?? '-'}
    </p>
  ),
}));

const open = (doc: object, route: string, more = {}) => {
  const fetchMock = mockApi({ ...signedIn, 'GET /workspaces/w1/documents/d1': { body: doc }, ...more });
  renderApp(<App />, { route });
  return fetchMock;
};

describe('Ruang baca', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('memilih satu bagian teks menyorotnya di PDF', async () => {
    open({ ...lease, chunks }, '/documents/d1');
    expect(await screen.findByRole('heading', { name: 'Office lease agreement' })).toBeInTheDocument();
    expect(await screen.findByText(/w1\/documents\/d1\/file sorot -/)).toBeInTheDocument();
    const passage = screen.getByRole('button', { name: 'The Tenant may end this lease early.' });
    await userEvent.click(passage);
    expect(await screen.findByText(/sorot c2/)).toBeInTheDocument();
    expect(passage).toHaveAttribute('aria-pressed', 'true');
  });

  it('tautan ke satu bagian langsung menyorotnya', async () => {
    open({ ...lease, chunks }, '/documents/d1?passage=c2');
    expect(await screen.findByText(/sorot c2/)).toBeInTheDocument();
  });

  it('dokumen hasil pindaian tetap bisa dilihat, dengan alasan kenapa tidak ada teksnya', async () => {
    open({ ...scan, id: 'd1', chunks: [] }, '/documents/d1');
    expect(await screen.findByText('No text to show')).toBeInTheDocument();
    expect(screen.getByText('This PDF is a scanned image, so there is no text to read')).toBeInTheDocument();
    expect(await screen.findByText(/sorot -/)).toBeInTheDocument();
  });

  it('bisa mencoba lagi jika layanan pembaca sempat mati', async () => {
    const error = 'The PDF reader could not be reached. Try again in a moment';
    let doc: object = { ...lease, status: 'FAILED', error, canRetry: true, chunks: [] };
    open(null!, '/documents/d1', {
      'GET /workspaces/w1/documents/d1': () => ({ body: doc }),
      'POST /workspaces/w1/documents/d1/read': () => {
        doc = { ...lease, chunks };
        return { body: doc };
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('The Tenant may end this lease early.')).toBeInTheDocument();
  });

  it('dokumen yang tidak ada dijelaskan', async () => {
    open(null!, '/documents/d1', {
      'GET /workspaces/w1/documents/d1': { status: 404, body: { message: 'Document not found' } },
    });
    expect(await screen.findByText('This document is not here')).toBeInTheDocument();
  });
});

describe('Lonceng', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('menandai sudah dibaca saat ditutup, dan membuka dokumennya', async () => {
    const document = { id: 'd1', name: lease.name, status: 'READY', error: null, pageCount: 6 };
    const items = [{ id: 'n1', readAt: null, createdAt: new Date().toISOString(), document }];
    const fetchMock = open({ ...lease, chunks }, '/team', {
      'GET /workspaces/w1/notifications': { body: { items, unread: 1 } },
      'POST /workspaces/w1/notifications/read': { status: 204 },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Ready to open, 6 pages/ }));
    expect(await screen.findByText('Text in this document')).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/read'))).toBe(true));
  });
});
