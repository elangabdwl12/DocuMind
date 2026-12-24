import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { mockApi, renderApp } from '@/test/utils';

describe('LoginPage', () => {
  beforeEach(() => {
    mockApi({
      'GET /auth/me': { status: 401, body: { message: 'Please sign in first' } },
      'POST /auth/login': { status: 401, body: { message: 'Incorrect email or password' } },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('menampilkan pesan validasi saat form kosong dikirim', async () => {
    renderApp(<App />, { route: '/login' });
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('kotak akun demo mengisi email dan password', async () => {
    renderApp(<App />, { route: '/login' });
    await userEvent.click(await screen.findByRole('button', { name: 'Fill in demo Member' }));
    expect(screen.getByLabelText('Email')).toHaveValue('raka@harbor.test');
    expect(screen.getByLabelText('Password')).toHaveValue('demo1234');
  });

  it('menampilkan pesan error dari server saat login gagal', async () => {
    renderApp(<App />, { route: '/login' });
    await userEvent.type(await screen.findByLabelText('Email'), 'maya@harbor.test');
    await userEvent.type(screen.getByLabelText('Password'), 'salah123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
  });
});
