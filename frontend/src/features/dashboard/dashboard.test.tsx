import { screen, within } from '@testing-library/react';
import App from '@/App';
import { lease, mockApi, renderApp, signedIn } from '@/test/utils';

describe('Dashboard', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sebelum ada pertanyaan menampilkan halaman yang ditambahkan', async () => {
    mockApi(signedIn);
    renderApp(<App />);
    expect(await screen.findByText('Pages added per day')).toBeInTheDocument();
    expect(screen.queryByText('Answers with a source')).not.toBeInTheDocument();
  });

  it('menghitung jawaban bersumber dan menautkan dokumen yang paling sering dikutip', async () => {
    const days = [
      { date: '2026-12-22', questions: 2, sourced: 2 },
      { date: '2026-12-23', questions: 1, sourced: 0 },
    ];
    const cited = [{ id: lease.id, name: lease.name, answers: 2 }];
    const fetch = mockApi({ ...signedIn, 'GET /workspaces/w1/insights': { body: { days, cited } } });
    renderApp(<App />);
    expect(await screen.findByRole('img', { name: '66%' })).toBeInTheDocument();
    expect(screen.getByText(/^2 of 3 answers point to a page\./)).toBeInTheDocument();
    expect(screen.getByText('3 questions in the last 14 days, from everyone in this workspace')).toBeInTheDocument();
    const row = screen.getByRole('link', { name: `${lease.name}, answers: 2` });
    expect(row).toHaveAttribute('href', '/documents/d1');
    expect(within(row).getByText('2')).toBeInTheDocument();
    expect(fetch.mock.calls.map(([url]) => String(url))).toContainEqual(
      expect.stringMatching(/insights\?timeZone=\w+/),
    );
  });
});
