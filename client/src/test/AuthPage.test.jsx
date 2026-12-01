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
    await user.click(screen.getByRole('button', { name: /login as customer/i }));

    await waitFor(() => expect(saveSession).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1' })));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/login$/);
    expect(JSON.parse(options.body)).toMatchObject({ email: 'aarav@example.com', password: 'Secret123!' });
    expect(await screen.findByText('Browse page')).toBeInTheDocument();
  });

  it('requires consent before registering and sends it to the server', async () => {
    const fetchMock = mockFetch({ id: 'u2', name: 'Diya', role: 'customer' });
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /sign up|create|register/i }));
    const consent = screen.getByRole('checkbox');
    expect(consent).toBeRequired();
    expect(consent).not.toBeChecked();

    await user.type(screen.getByLabelText(/full name|name/i), 'Diya Mehta');
    await user.type(screen.getByLabelText(/email/i), 'diya@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret123!');
    await user.click(consent);
    await user.click(screen.getByRole('button', { name: /register as customer/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/register$/);
    expect(JSON.parse(options.body)).toMatchObject({ name: 'Diya Mehta', consent: true, role: 'customer' });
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
    await user.click(screen.getByRole('button', { name: /login as customer/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
  });
});
