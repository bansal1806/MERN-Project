import { describe, expect, it, vi } from 'vitest';
import { ApiError, api, apiList } from '../services/api';

function reply(status, body) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

describe('api client', () => {
  it('unwraps the data field and sends cookies', async () => {
    const fetchMock = vi.fn(() => reply(200, { success: true, data: { id: 'u1' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.get('/users/me')).resolves.toEqual({ id: 'u1' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/users\/me$/);
    expect(options.credentials).toBe('include');
  });

  it('drops empty query values', async () => {
    const fetchMock = vi.fn(() => reply(200, { success: true, data: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await api.get('/listings', { q: 'tent', category: '', lat: undefined, radiusKm: 25 });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/listings\?q=tent&radiusKm=25$/);
  });

  it('returns items and meta for paged lists', async () => {
    vi.stubGlobal('fetch', () => reply(200, { success: true, data: [{ id: 1 }], meta: { total: 1 } }));
    await expect(apiList('/bookings')).resolves.toEqual({ items: [{ id: 1 }], meta: { total: 1 } });
  });

  it('turns server errors into ApiError with the code', async () => {
    vi.stubGlobal('fetch', () =>
      reply(409, { success: false, error: { code: 'ACTIVE_BOOKINGS', message: 'Finish your bookings first' } }),
    );
    const error = await api.delete('/users/me').catch((err) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.code).toBe('ACTIVE_BOOKINGS');
    expect(error.message).toBe('Finish your bookings first');
  });

  it('refreshes the session once after a 401 and retries', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => reply(401, { success: false, error: { message: 'Expired' } }))
      .mockImplementationOnce(() => reply(200, { success: true, data: { ok: true } }))
      .mockImplementationOnce(() => reply(200, { success: true, data: [1, 2] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.get('/bookings')).resolves.toEqual([1, 2]);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/auth\/refresh$/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not try to refresh when the login itself fails', async () => {
    const fetchMock = vi.fn(() => reply(401, { success: false, error: { message: 'Wrong email or password' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.post('/auth/login', {})).rejects.toThrow('Wrong email or password');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
