import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '@/context/auth';
import { WorkspaceProvider } from '@/context/workspace';
import type { Chunk, Doc, Folder } from '@/lib/types';

type Handler = (init?: RequestInit) => { status?: number; body?: unknown };

/**
 * Ganti fetch dengan respons palsu berdasarkan "METHOD /path".
 * Path yang tidak terdaftar menjawab 404 agar test gagal dengan jelas.
 */
export function mockApi(routes: Record<string, Handler | { status?: number; body?: unknown }>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const key = `${init?.method ?? 'GET'} ${url.pathname.replace(/^\/api/, '')}`;
    const route = routes[key];
    const result =
      typeof route === 'function' ? route(init) : (route ?? { status: 404, body: { message: `No mock: ${key}` } });
    const status = result.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(result.body ?? null), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function renderApp(ui: React.ReactElement, { route = '/' } = {}) {
  // staleTime sama dengan main.tsx, agar masalah cache antar halaman ikut terlihat di test.
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <WorkspaceProvider>{ui}</WorkspaceProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export const maya = {
  id: 'u1',
  name: 'Maya Hartono',
  email: 'maya@harbor.test',
  avatarUrl: null,
  createdAt: '2026-12-01',
};
export const raka = {
  id: 'u2',
  name: 'Raka Wijaya',
  email: 'raka@harbor.test',
  avatarUrl: null,
  createdAt: '2026-12-01',
};
export const harbor = (role: 'OWNER' | 'ADMIN' | 'MEMBER') => ({
  id: 'w1',
  name: 'Harbor Studio',
  slug: 'harbor-studio',
  createdAt: '2026-12-01',
  role,
  memberCount: 2,
});
export const members = [
  { id: 'm1', role: 'OWNER', joinedAt: '2026-12-01', user: maya },
  { id: 'm2', role: 'MEMBER', joinedAt: '2026-12-02', user: raka },
];

export const contracts: Folder = { id: 'f1', name: 'Contracts', documentCount: 1, canManage: true };
export const people: Folder = { id: 'f2', name: 'People', documentCount: 0, canManage: false };

export const lease: Doc = {
  id: 'd1',
  name: 'Office lease agreement',
  tags: ['Signed'],
  status: 'READY',
  error: null,
  sizeBytes: 400_000,
  pageCount: 6,
  createdAt: new Date().toISOString(),
  folder: { id: 'f1', name: 'Contracts' },
  uploadedBy: { id: 'u1', name: 'Maya Hartono' },
  canManage: true,
  canRetry: false,
};
export const scan: Doc = {
  ...lease,
  id: 'd2',
  name: 'Supplier invoice scan',
  tags: [],
  status: 'FAILED',
  error: 'This PDF is a scanned image, so there is no text to read',
  sizeBytes: 4_600_000,
  pageCount: 3,
  folder: null,
  canManage: false,
};

export const chunks: Chunk[] = [
  { id: 'c1', page: 1, text: 'This lease is made between two parties.', rects: [[0.1, 0.1, 0.8, 0.02]] },
  { id: 'c2', page: 4, text: 'The Tenant may end this lease early.', rects: [[0.1, 0.2, 0.7, 0.02]] },
];

/** Jawaban API untuk pengguna yang sudah masuk, dengan dua dokumen dan dua folder. */
export const signedIn = {
  'GET /auth/me': { body: maya },
  'GET /workspaces': { body: [harbor('OWNER')] },
  'GET /workspaces/w1/documents': { body: [lease, scan] },
  'GET /workspaces/w1/notifications': { body: { items: [], unread: 0 } },
  'GET /workspaces/w1/folders': { body: [contracts, people] },
  'GET /workspaces/w1/insights': { body: { days: [], cited: [] } },
  'GET /workspaces/w1/ai': { body: { connection: null, passages: { total: 2, ready: 0 } } },
};
