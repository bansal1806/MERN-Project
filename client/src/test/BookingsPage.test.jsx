import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BookingsPage from '../pages/BookingsPage';
import { mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({ connectSocket: () => ({ on() {}, off() {} }), disconnectSocket() {} }));

const booking = (overrides = {}) => ({
  id: 'b1',
  bookingNo: 'UR-1001',
  status: 'delivered',
  source: 'cart',
  startDate: '2026-12-05T00:00:00.000Z',
  endDate: '2026-12-06T00:00:00.000Z',
  items: [{ titleSnapshot: 'Marigold backdrop', qty: 1 }],
  vendor: { businessName: 'Royal Decorators', phone: '+919000000002' },
  amounts: { total: 450000, discount: 0, deposit: 200000 },
  payment: { paidAt: '2026-11-30T10:00:00.000Z', paidAmount: 450000 },
  handover: { deliveredAt: new Date().toISOString(), deliveryPhotos: ['https://img/d1.jpg'] },
  reportBy: new Date(Date.now() + 3600000).toISOString(),
  ...overrides,
});

describe('BookingsPage timeline and actions', () => {
  it('marks finished steps on the timeline and confirms delivery', async () => {
    let current = booking();
    const calls = mockApi({
      'GET /bookings': () => [current],
      'POST /bookings/b1/confirm-delivery': () => {
        current = booking({ status: 'in_use' });
        return current;
      },
    });
    renderPage(<BookingsPage />, { path: '/bookings', route: '/bookings' });
    const user = userEvent.setup();

    expect(await screen.findByText('UR-1001')).toBeInTheDocument();
    const steps = document.querySelectorAll('.timeline > div');
    const done = [...steps].filter((s) => s.classList.contains('done')).map((s) => s.textContent);
    expect(done).toEqual(['awaiting payment', 'pending vendor', 'confirmed', 'delivered']);
    expect(screen.getByAltText('Delivery photos')).toHaveAttribute('src', 'https://img/d1.jpg');
    expect(screen.getByRole('button', { name: /report a problem/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm good delivery/i }));
    expect(await screen.findByText('Thanks! Delivery confirmed.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/bookings/b1/confirm-delivery')).toBe(true);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /confirm good delivery/i })).not.toBeInTheDocument(),
    );
  });

  it('shows a pending damage claim with accept and dispute options', async () => {
    mockApi({
      'GET /bookings': () => [
        booking({
          status: 'returned',
          damageClaim: { status: 'pending', amount: 80000, respondBy: '2026-12-09T10:00:00.000Z' },
        }),
      ],
    });
    renderPage(<BookingsPage />, { path: '/bookings', route: '/bookings' });

    expect(await screen.findByText('₹800')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept claim' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dispute claim' })).toBeInTheDocument();
  });

  it('opens a single booking from a notification link', async () => {
    const calls = mockApi({ 'GET /bookings/b1': () => booking({ status: 'completed' }) });
    renderPage(<BookingsPage />, { path: '/bookings/:id', route: '/bookings/b1' });

    expect(await screen.findByText('Booking details')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /all bookings/i })).toHaveAttribute('href', '/bookings');
    expect(screen.getByRole('button', { name: /write review/i })).toBeInTheDocument();
    expect(calls.map((c) => c.path)).toEqual(['/bookings/b1']);
  });
});
