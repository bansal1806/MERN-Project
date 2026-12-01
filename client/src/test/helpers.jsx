import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext, CartContext } from '../context/contexts';
import { UiProvider } from '../context/UiContext';

export const customer = { id: 'u1', name: 'Aarav Sharma', email: 'aarav@example.com', role: 'customer' };

export function mockApi(routes) {
  const calls = [];
  const fetchMock = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const path = new URL(url, 'http://localhost').pathname.replace(/^.*\/api\/v1/, '');
    const body = options.body && typeof options.body === 'string' ? JSON.parse(options.body) : undefined;
    calls.push({ method, path, body });
    const handler = routes[`${method} ${path}`];
    if (!handler) {
      return new Response(JSON.stringify({ success: false, error: { message: `No mock for ${method} ${path}` } }), {
        status: 404,
      });
    }
    const result = await (typeof handler === 'function' ? handler(body) : handler);
    const status = result?.httpStatus ?? 200;
    const payload = result?.httpStatus ? result.json : { success: true, data: result };
    return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

export function renderPage(element, { path = '/', route = '/', user = customer, cart } = {}) {
  const cartValue = {
    items: [],
    count: 0,
    addItem: vi.fn(),
    setQty: vi.fn(),
    clear: vi.fn(),
    trip: null,
    setTrip: vi.fn(),
    ...cart,
  };
  return render(
    <AuthContext.Provider value={{ user, loading: false, saveSession: vi.fn(), refreshUser: vi.fn(), logout: vi.fn() }}>
      <CartContext.Provider value={cartValue}>
        <UiProvider>
          <MemoryRouter initialEntries={[route]}>
            <Routes>
              <Route path={path} element={element} />
              <Route path="*" element={<p>Navigated away</p>} />
            </Routes>
          </MemoryRouter>
        </UiProvider>
      </CartContext.Provider>
    </AuthContext.Provider>,
  );
}
