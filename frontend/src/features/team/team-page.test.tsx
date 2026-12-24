import { screen, within } from '@testing-library/react';
import App from '@/App';
import { raka, harbor, members, mockApi, renderApp, maya } from '@/test/utils';

describe('TeamPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Owner bisa mengubah peran dan melihat kartu tautan undangan', async () => {
    mockApi({
      'GET /auth/me': { body: maya },
      'GET /workspaces': { body: [harbor('OWNER')] },
      'GET /workspaces/w1/members': { body: members },
      'GET /workspaces/w1/invites': { body: [] },
    });
    renderApp(<App />, { route: '/team' });
    const list = await screen.findByRole('list', { name: 'Members' });
    expect(within(list).getByRole('combobox', { name: 'Role for Raka Wijaya' })).toHaveValue('MEMBER');
    expect(within(list).getByRole('button', { name: 'Remove Raka Wijaya' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create link/ })).toBeInTheDocument();
  });

  it('Member hanya melihat daftar anggota tanpa kontrol peran', async () => {
    mockApi({
      'GET /auth/me': { body: raka },
      'GET /workspaces': { body: [harbor('MEMBER')] },
      'GET /workspaces/w1/members': { body: members },
    });
    renderApp(<App />, { route: '/team' });
    const list = await screen.findByRole('list', { name: 'Members' });
    expect(within(list).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create link/ })).not.toBeInTheDocument();
    expect(screen.getByText('Owners and Admins manage invites')).toBeInTheDocument();
  });
});
