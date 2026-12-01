import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthPage from '../pages/AuthPage';
import { AuthContext } from '../context/contexts';

function renderPage(saveSession = vi.fn()) {
  render(
    <AuthContext.Provider value={{ user: null, loading: false, saveSession, refreshUser: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/browse" element={<p>Browse page</p>} />
          <Route path="/admin" element={<p>Admin page</p>} />
          <Route path="/vendor" element={<p>Vendor page</p>} />
          <Route path="/vendor/onboarding" element={<p>Onboarding page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return saveSession;
}

function mockFetch(user) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify({ success: true, data: { user } }), { status: 200 })),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('AuthPage', () => {
  it('logs a customer in and goes to browse', async () => {
    const fetchMock = mockFetch({ id: 'u1', name: 'Aarav', role: 'customer' });
    const saveSession = renderPage();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/email/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret123!');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(saveSession).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1' })));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/login$/);
    expect(JSON.parse(options.body)).toEqual({ email: 'aarav@example.com', password: 'Secret123!' });
    expect(await screen.findByText('Browse page')).toBeInTheDocument();
  });

  it.each([
    ['Admin page', { role: 'admin' }],
    ['Vendor page', { role: 'vendor', vendorStatus: 'approved' }],
    ['Onboarding page', { role: 'vendor', vendorStatus: 'pending' }],
  ])('uses the same form for everyone and opens the right place: %s', async (page, account) => {
    mockFetch({ id: 'u3', name: 'Someone', ...account });
    renderPage();
    const user = userEvent.setup();

    expect(screen.queryByRole('button', { name: /vendor|admin|customer/i })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/email/i), 'someone@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret123!');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText(page)).toBeInTheDocument();
  });

  it('requires consent before registering and sends it to the server', async () => {
    const fetchMock = mockFetch({ id: 'u2', name: 'Diya', role: 'customer' });
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Register now' }));
    const consent = screen.getByRole('checkbox');
    expect(consent).toBeRequired();
    expect(consent).not.toBeChecked();

    await user.type(screen.getByLabelText(/full name|name/i), 'Diya Mehta');
    await user.type(screen.getByLabelText(/email/i), 'diya@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret123!');
    await user.click(consent);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/register$/);
    expect(JSON.parse(options.body)).toEqual({
      name: 'Diya Mehta',
      email: 'diya@example.com',
      password: 'Secret123!',
      consent: true,
    });
  });

  it('shows the server error message when login fails', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(JSON.stringify({ success: false, error: { message: 'Wrong email or password' } }), {
          status: 401,
        }),
      ),
    );
    renderPage();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/email/i), 'x@example.com');
    await user.type(screen.getByLabelText(/password/i), 'bad-password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
  });
});
