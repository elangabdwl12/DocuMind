import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'sonner';
import App from '@/App';
import type { Doc } from '@/lib/types';
import { lease, mockApi, renderApp, signedIn } from '@/test/utils';

/** Pengganti XMLHttpRequest yang selesai saat test menyuruhnya. */
class FakeXhr {
  static sent: FakeXhr[] = [];
  upload: { onprogress?: (e: { loaded: number; total: number }) => void } = {};
  onload?: () => void;
  status = 0;
  response: unknown = null;
  url = '';
  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader() {}
  send() {
    FakeXhr.sent.push(this);
  }
  finish(status: number, response: unknown = null) {
    Object.assign(this, { status, response });
    this.onload!();
  }
}

const pdf = (name: string, size = 1000) => {
  const file = new File(['%PDF-'], name, { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

/** Server palsu yang mengingat dokumen, seperti aslinya. */
function setup() {
  const docs: Doc[] = [lease];
  const fetchMock = mockApi({
    ...signedIn,
    'GET /workspaces/w1/documents': () => ({ body: [...docs] }),
    'POST /workspaces/w1/documents': (init) => {
      const input = JSON.parse(String(init!.body)) as { name: string };
      const doc: Doc = { ...lease, id: `new${docs.length}`, name: input.name, status: 'UPLOADING', pageCount: null };
      docs.unshift(doc);
      return { status: 201, body: doc };
    },
  });
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  const posts = () =>
    fetchMock.mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)) as unknown);
  renderApp(
    <>
      <App />
      <Toaster />
    </>,
    { route: '/documents?folder=f1' },
  );
  return { docs, posts };
}

const row = async (name: string) => (await screen.findByRole('heading', { name })).closest('li')!;

describe('Unggah PDF', () => {
  beforeEach(() => void (FakeXhr.sent = []));
  afterEach(() => vi.unstubAllGlobals());

  it('menampilkan kemajuan kirim, lalu status membaca, lalu siap', async () => {
    const { docs, posts } = setup();
    await userEvent.upload(await screen.findByLabelText('Choose PDF files'), pdf('Supplier terms.pdf'));
    expect(posts()).toEqual([{ name: 'Supplier terms', sizeBytes: 1000, folderId: 'f1' }]);
    await waitFor(() => expect(FakeXhr.sent).toHaveLength(1));
    expect(FakeXhr.sent[0].url).toBe('/api/workspaces/w1/documents/new1/file');

    FakeXhr.sent[0].upload.onprogress!({ loaded: 420, total: 1000 });
    expect(await within(await row('Supplier terms')).findByText('42%')).toBeInTheDocument();

    docs[0] = { ...docs[0], status: 'READING' };
    FakeXhr.sent[0].finish(200);
    expect(await within(await row('Supplier terms')).findByText('Reading the text')).toBeInTheDocument();
    docs[0] = { ...docs[0], status: 'READY', pageCount: 24 }; // dimuat ulang sendiri selama masih dibaca
    expect(await within(await row('Supplier terms')).findByText('Ready')).toBeInTheDocument();
  });

  it('mengirim paling banyak dua berkas sekaligus', async () => {
    const { posts } = setup();
    await userEvent.upload(await screen.findByLabelText('Choose PDF files'), [
      pdf('a.pdf'),
      pdf('b.pdf'),
      pdf('c.pdf'),
    ]);
    await waitFor(() => expect(FakeXhr.sent).toHaveLength(2));
    expect(posts()).toHaveLength(2);
    FakeXhr.sent[0].finish(200);
    await waitFor(() => expect(FakeXhr.sent).toHaveLength(3));
  });

  it('menolak berkas yang salah sebelum dikirim, dan berkas lain tetap jalan', async () => {
    const { posts } = setup();
    await screen.findByLabelText('Choose PDF files');
    const files = [pdf('foto.png'), pdf('besar.pdf', 10_000_001), pdf('baik.pdf')];
    fireEvent.drop(window, { dataTransfer: { types: ['Files'], files } });
    expect(await screen.findByText('Only PDF files can be uploaded')).toBeInTheDocument();
    expect(await screen.findByText('A PDF can be at most 10 MB')).toBeInTheDocument();
    await waitFor(() => expect(posts()).toEqual([{ name: 'baik', sizeBytes: 1000, folderId: 'f1' }]));
  });

  it('menampilkan alasan penolakan server', async () => {
    setup();
    await userEvent.upload(await screen.findByLabelText('Choose PDF files'), pdf('palsu.pdf'));
    await waitFor(() => expect(FakeXhr.sent).toHaveLength(1));
    FakeXhr.sent[0].finish(400, { message: 'This file is damaged or is not a real PDF' });
    expect(await screen.findByText('This file is damaged or is not a real PDF')).toBeInTheDocument();
  });

  it('petunjuk muncul saat berkas diseret masuk, dengan nama folder tujuan', async () => {
    setup();
    await screen.findByLabelText('Choose PDF files');
    const dataTransfer = { types: ['Files'], files: [] };
    fireEvent.dragEnter(window, { dataTransfer });
    expect(await screen.findByText('Drop to add to Contracts')).toBeInTheDocument();
    fireEvent.dragLeave(window, { dataTransfer });
    await waitFor(() => expect(screen.queryByText('Drop to add to Contracts')).not.toBeInTheDocument());
  });
});
