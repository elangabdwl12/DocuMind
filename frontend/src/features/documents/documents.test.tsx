import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { contracts, lease, mockApi, renderApp, signedIn } from '@/test/utils';

const list = () => screen.findByRole('list', { name: 'Documents' });
const rows = async () =>
  within(await list())
    .getAllByRole('heading')
    .map((h) => h.textContent);
const bodyOf = (fetchMock: ReturnType<typeof mockApi>, method: string) => {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  return { url: String(call?.[0]), body: JSON.parse(String(call?.[1]?.body ?? 'null')) as unknown };
};

describe('DocumentsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('menampilkan alasan gagal, dan aksi hanya untuk dokumen yang boleh diubah', async () => {
    mockApi(signedIn);
    renderApp(<App />, { route: '/documents' });
    expect(await rows()).toEqual(['Office lease agreement', 'Supplier invoice scan']);
    expect(screen.getByText('This PDF is a scanned image, so there is no text to read')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for Office lease agreement' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for Supplier invoice scan' })).not.toBeInTheDocument();
  });

  it('menyaring menurut folder, label, dan kata, lalu menghapus saringan', async () => {
    mockApi(signedIn);
    renderApp(<App />, { route: '/documents' });
    await userEvent.click(await screen.findByRole('button', { name: 'No folder 1' }));
    await waitFor(async () => expect(await rows()).toEqual(['Supplier invoice scan']));
    await userEvent.type(screen.getByRole('searchbox'), 'lease');
    await userEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
    await waitFor(async () => expect(await rows()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Show documents labeled Signed' }));
    await waitFor(async () => expect(await rows()).toEqual(['Office lease agreement']));
  });

  it('saringan dibaca dari alamat halaman', async () => {
    mockApi(signedIn);
    renderApp(<App />, { route: '/documents?q=invoice' });
    expect(await rows()).toEqual(['Supplier invoice scan']);
  });

  it('mengubah folder dan label dokumen', async () => {
    const fetchMock = mockApi({ ...signedIn, 'PATCH /workspaces/w1/documents/d1': { body: lease } });
    renderApp(<App />, { route: '/documents' });
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Office lease agreement' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit details' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit document' });
    await userEvent.selectOptions(within(dialog).getByLabelText('Folder'), 'No folder');
    await userEvent.type(within(dialog).getByLabelText('Labels'), ', Office');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(fetchMock, 'PATCH').body).toEqual({
      name: 'Office lease agreement',
      folderId: null,
      tags: ['Signed', 'Office'],
    });
  });

  it('membuat folder dan menampilkan penolakan server', async () => {
    let status = 409;
    const fetchMock = mockApi({
      ...signedIn,
      'POST /workspaces/w1/folders': () => ({
        status,
        body: status === 409 ? { message: 'A folder with this name already exists' } : contracts,
      }),
    });
    renderApp(<App />, { route: '/documents' });
    await userEvent.click(await screen.findByRole('button', { name: 'New folder' }));
    await userEvent.type(await screen.findByLabelText('Folder name'), 'Contracts');
    await userEvent.click(screen.getByRole('button', { name: 'Create folder' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A folder with this name already exists');
    status = 201;
    await userEvent.click(screen.getByRole('button', { name: 'Create folder' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(fetchMock, 'POST').body).toEqual({ name: 'Contracts' });
  });

  it('menghapus folder yang sedang dibuka, lalu kembali ke semua dokumen', async () => {
    const fetchMock = mockApi({ ...signedIn, 'DELETE /workspaces/w1/folders/f1': { status: 204 } });
    renderApp(<App />, { route: '/documents?folder=f1' });
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for folder Contracts' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete folder' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete folder' }));
    await waitFor(async () => expect(await rows()).toHaveLength(2));
    expect(bodyOf(fetchMock, 'DELETE').url).toMatch(/folders\/f1$/);
  });
});

describe('Dashboard', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tanpa Gemini, kolom di dashboard mencari isi dokumen', async () => {
    const results = [
      { id: 'c1', page: 1, text: 'Signed today', match: 'words', document: { id: 'd1', name: lease.name } },
    ];
    mockApi({ ...signedIn, 'GET /workspaces/w1/search': { body: { words: ['signed'], results, notice: null } } });
    renderApp(<App />);
    expect(await screen.findByText('1 file could not be read.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Search inside documents'), 'signed{Enter}');
    expect(await screen.findByRole('link', { name: /Office lease agreement, page 1/ })).toBeInTheDocument();
  });
});
