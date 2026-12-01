import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminPage from '../pages/AdminPage';
import { mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({ connectSocket: () => ({ on() {}, off() {} }), disconnectSocket() {} }));

const page = (items, total = items.length) => ({
  httpStatus: 200,
  json: { success: true, data: items, meta: { total } },
});

describe('admin menu', () => {
  it('marks the current page and updates its count after an action', async () => {
    let waiting = [{ id: 'l1', title: 'Sofa', type: 'rental', status: 'pending_review', images: [] }];
    mockApi({
      'GET /admin/vendor-applications': page([], 3),
      'GET /admin/vendors': page([], 2),
      'GET /admin/listings': () => page(waiting),
      'GET /admin/disputes': page([]),
      'GET /admin/payouts': page([]),
      'PATCH /admin/listings/l1/status': () => {
        waiting = [];
        return {};
      },
    });
    renderPage(<AdminPage />, {
      path: '/admin/*',
      route: '/admin/listings',
      user: { id: 'a1', role: 'admin' },
    });

    const menu = within(screen.getByRole('navigation', { name: 'Admin menu' }));
    const listings = await menu.findByRole('link', { name: 'Listings, 1 waiting' });
    expect(listings).toHaveAttribute('aria-current', 'page');
    expect(listings).toHaveAttribute('href', '/admin/listings');
    expect(menu.getByRole('link', { name: 'Vendor applications, 3 waiting' })).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Vendor KYC, 2 waiting' })).not.toHaveAttribute('aria-current');
    expect(menu.getByRole('link', { name: 'Disputes' })).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Listings' })).toBeInTheDocument();

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await menu.findByRole('link', { name: 'Listings' })).toBeInTheDocument();
  });
});
