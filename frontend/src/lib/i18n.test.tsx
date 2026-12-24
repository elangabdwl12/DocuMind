import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { mockApi, renderApp, signedIn } from '@/test/utils';
import { relativeTime } from './format';
import { setLang, t, translate } from './i18n';
import { ID } from './i18n-id';

describe('Dua bahasa', () => {
  afterEach(() => {
    setLang('en');
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('mengisi parameter dan membiarkan teks yang tidak dikenal', () => {
    expect(t('Remove {name}', { name: 'Raka' })).toBe('Remove Raka');
    setLang('id');
    expect(t('Remove {name}', { name: 'Raka' })).toBe('Keluarkan Raka');
    expect(translate('My own document')).toBe('My own document');
    expect(relativeTime('2026-12-22T09:00:00Z', new Date('2026-12-22T12:00:00Z'))).toBe('3 jam lalu');
    expect(relativeTime('2026-08-10T12:00:00Z', new Date('2026-12-22T12:00:00Z'))).toBe('10 Agu 2026');
  });

  it('setiap terjemahan memakai parameter yang sama dengan teks Inggrisnya', () => {
    const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const [en, id] of Object.entries(ID)) expect(params(id), en).toEqual(params(en));
  });

  it('menu bahasa mengganti seluruh halaman, termasuk pesan dari server, dan tersimpan', async () => {
    mockApi(signedIn);
    renderApp(<App />, { route: '/documents' });
    expect(await screen.findByText(/This PDF is a scanned image/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Language: EN' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Bahasa Indonesia' }));

    expect(await screen.findByText(/PDF ini hasil pindaian/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pengaturan' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dokumen', level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('id'));
    expect(localStorage.getItem('documind-lang')).toBe('id');
  });

  it('pesan validasi dan pesan server ikut berbahasa Indonesia', async () => {
    setLang('id');
    mockApi({
      'GET /auth/me': { status: 401 },
      'POST /auth/login': { status: 401, body: { message: 'Incorrect email or password' } },
    });
    renderApp(<App />, { route: '/login' });
    await userEvent.click(await screen.findByRole('button', { name: 'Masuk' }));
    expect(await screen.findByText('Email wajib diisi')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Email'), 'maya@harbor.test');
    await userEvent.type(screen.getByLabelText('Password'), 'salah123');
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(await screen.findByText('Email atau password salah')).toBeInTheDocument();
  });
});
