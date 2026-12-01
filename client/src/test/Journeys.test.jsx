import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import App from '../App';
import AdminPage from '../pages/AdminPage';
import CartPage from '../pages/CartPage';
import VendorDashboardPage from '../pages/VendorDashboardPage';
import { CartProvider } from '../context/CartContext';
import { AuthContext } from '../context/contexts';
import { UiProvider } from '../context/UiContext';
import { useCart } from '../hooks/useCart';
import { daysFromToday } from '../utils/format';
import { afterLogin } from '../utils/home';
import { quoteState } from '../utils/quotes';
import { isValidTrip, lastDay, tripFromRange } from '../utils/trip';
import { mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({
  connectSocket: () => ({ on() {}, off() {} }),
  disconnectSocket() {},
  joinThread() {},
}));

const admin = { id: 'a1', role: 'admin' };

beforeEach(() => localStorage.clear());

describe('booking dates', () => {
  it('turn a date range into a start day and a number of days', () => {
    const range = { startDate: daysFromToday(10), endDate: daysFromToday(12) };
    const trip = { startDate: daysFromToday(10), days: 3 };
    expect(tripFromRange(range)).toEqual(trip);
    expect(lastDay(trip)).toBe(range.endDate);
  });

  it('reject past, reversed, unfinished and very long ranges', () => {
    const bad = [
      [daysFromToday(-1), daysFromToday(2)],
      [daysFromToday(5), daysFromToday(4)],
      [daysFromToday(5), ''],
      ['', ''],
      [null, null],
      [daysFromToday(1), daysFromToday(90)],
    ];
    for (const [startDate, endDate] of bad) expect(tripFromRange({ startDate, endDate })).toBeNull();
    expect(isValidTrip({ startDate: '9999-99-99', days: 2 })).toBe(false);
    expect(lastDay({ startDate: '', days: 2 })).toBe('');
  });

  it('are remembered after a reload, ignored once past, and cleared with the cart', async () => {
    function Probe() {
      const { trip, setTrip, clear } = useCart();
      return (
        <>
          <p>{trip ? `${trip.startDate} for ${trip.days}` : 'no dates'}</p>
          <button onClick={() => setTrip({ startDate: daysFromToday(9), days: 4 })}>choose</button>
          <button onClick={clear}>clear</button>
        </>
      );
    }
    const open = () =>
      render(
        <CartProvider>
          <Probe />
        </CartProvider>,
      );

    const first = open();
    fireEvent.click(screen.getByText('choose'));
    first.unmount();
    const second = open();
    expect(screen.getByText(`${daysFromToday(9)} for 4`)).toBeInTheDocument();
    fireEvent.click(screen.getByText('clear'));
    second.unmount();
    expect(localStorage.getItem('utsav_trip_v1')).toBe('null');

    localStorage.setItem('utsav_trip_v1', JSON.stringify({ startDate: daysFromToday(-2), days: 4 }));
    open();
    expect(screen.getByText('no dates')).toBeInTheDocument();
  });

  it('cannot be paid for until the newest date is saved, even on a slow connection', async () => {
    const pending = [];
    const view = { vendors: [], totals: { rent: 100, total: 100 }, creditBalance: 0 };
    mockApi({
      'GET /users/me': { id: 'u1', addresses: [{ id: 'a1', label: 'Home', line1: 'Street' }] },
      'PUT /cart': (body) => new Promise((resolve) => pending.push({ body, finish: () => resolve(view) })),
    });
    renderPage(<CartPage />, {
      path: '/cart',
      route: '/cart',
      cart: {
        items: [{ listingId: 'l1', title: 'Chair', pricePerDay: 100, depositPerUnit: 0, qty: 1 }],
        trip: { startDate: daysFromToday(10), days: 3 },
      },
    });

    const start = await screen.findByLabelText('Start');
    expect(start).toHaveValue(daysFromToday(10));
    expect(screen.getByLabelText('Days')).toHaveValue(3);
    await screen.findByLabelText('Event address');
    await waitFor(() => expect(pending).not.toHaveLength(0));
    if (!pending[0].body.eventAddressId) {
      pending[0].finish();
      await waitFor(() => expect(pending).toHaveLength(2));
    }
    pending.at(-1).finish();
    const button = await screen.findByRole('button', { name: 'Pay with Razorpay' });
    await waitFor(() => expect(button).toBeEnabled());
    const ready = pending.length;

    fireEvent.change(start, { target: { value: daysFromToday(20) } });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Updating prices...');
    await waitFor(() => expect(pending).toHaveLength(ready + 1));

    fireEvent.change(start, { target: { value: daysFromToday(30) } });
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(pending, 'the newest date waits for the older save').toHaveLength(ready + 1);

    pending.at(-1).finish();
    await waitFor(() => expect(pending).toHaveLength(ready + 2));
    expect(pending.at(-1).body.startDate).toBe(daysFromToday(30));
    expect(button).toBeDisabled();

    pending.at(-1).finish();
    await waitFor(() => expect(button).toBeEnabled());

    fireEvent.change(start, { target: { value: '' } });
    expect(button).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a start date');
  });
});

describe('returning to a page after logging in', () => {
  it('only uses pages that account can open', () => {
    const vendor = { role: 'vendor', vendorStatus: 'approved' };
    expect(afterLogin({ role: 'customer' }, '/bookings/b1')).toBe('/bookings/b1');
    expect(afterLogin({ role: 'customer' }, '/vendors/v1')).toBe('/vendors/v1');
    expect(afterLogin({ role: 'customer' }, '/admin/users')).toBe('/browse');
    expect(afterLogin(vendor, '/vendor/orders')).toBe('/vendor/orders');
    expect(afterLogin(vendor, '/cart')).toBe('/vendor');
    expect(afterLogin({ ...vendor, vendorStatus: 'pending' }, '/vendor/orders')).toBe('/vendor/onboarding');
    expect(afterLogin({ role: 'admin' }, '/admin/disputes')).toBe('/admin/disputes');
    expect(afterLogin({ role: 'admin' }, '/administrator')).toBe('/admin');
    for (const role of ['customer', 'vendor', 'admin']) {
      expect(afterLogin({ role, vendorStatus: 'approved' }, '//evil.example')).not.toContain('evil');
    }
  });

  it('remembers the page a visitor tried to open', () => {
    function Address() {
      const { pathname, search } = useLocation();
      return <p>{`at ${pathname}${search}`}</p>;
    }
    mockApi({});
    render(
      <AuthContext.Provider value={{ user: null, loading: false, saveSession: vi.fn() }}>
        <CartProvider>
          <UiProvider>
            <MemoryRouter initialEntries={['/cart?from=test']}>
              <App />
              <Address />
            </MemoryRouter>
          </UiProvider>
        </CartProvider>
      </AuthContext.Provider>,
    );
    expect(screen.getByText('at /auth?next=%2Fcart%3Ffrom%3Dtest')).toBeInTheDocument();
  });
});

describe('quote negotiation', () => {
  const round = (by, agreed) => ({ by, amount: 100, agreed });
  const rounds = [round('vendor'), round('customer'), round('vendor'), round('customer')];

  it('lets the vendor answer after the third counter-offer, without another one', () => {
    const quote = { status: 'countered', rounds };
    expect(quoteState(quote, 'vendor')).toMatchObject({ countersUsed: 3, myTurn: true, canCounter: false });
    expect(quoteState(quote, 'customer')).toMatchObject({ open: true, myTurn: false });
  });

  it('does not count agreeing as a counter-offer, and stops further ones', () => {
    const quote = { status: 'countered', rounds: [...rounds.slice(0, 2), round('vendor', true)] };
    expect(quoteState(quote, 'customer')).toMatchObject({ countersUsed: 1, myTurn: true, canCounter: false });
  });
});

describe('vendor desk', () => {
  it.each(['pending', 'rejected', 'suspended'])(
    'sends a %s vendor to onboarding without failed requests',
    async (status) => {
      const calls = mockApi({ 'GET /vendors/me': { id: 'v1', status, businessName: 'Shree Ram' } });
      renderPage(<VendorDashboardPage />, { path: '/vendor', route: '/vendor', user: { id: 'u2', role: 'vendor' } });
      expect(await screen.findByText('Navigated away')).toBeInTheDocument();
      expect(calls.map((c) => c.path)).toEqual(['/vendors/me']);
    },
  );
});

describe('admin money and evidence', () => {
  const dispute = {
    id: 'd1',
    status: 'open',
    reason: 'quality',
    claimAmount: 20000,
    evidence: ['https://files/proof.jpg'],
    responses: [{ message: 'The fabric was torn' }],
    bookingId: { id: 'b1', bookingNo: 'UR-1', amounts: { deposit: 50000, total: 90000 } },
  };
  const open = (tab) => renderPage(<AdminPage />, { path: '/admin/*', route: `/admin/${tab}`, user: admin });

  it('shows the evidence and opens the messages from both sides', async () => {
    mockApi({
      'GET /admin/disputes': [dispute],
      'GET /bookings/b1/dispute': {
        ...dispute,
        viewerRole: 'admin',
        raisedByRole: 'customer',
        responses: [
          { at: '2026-12-01', role: 'customer', message: 'The fabric was torn', files: ['https://files/more.jpg'] },
          { at: '2026-12-02', role: 'vendor', message: 'It was fine when delivered', files: [] },
        ],
      },
    });
    open('disputes');
    const user = userEvent.setup();

    const proof = await screen.findByRole('img', { name: 'Dispute evidence' });
    expect(proof.closest('a')).toHaveAttribute('href', 'https://files/proof.jpg');
    await user.click(screen.getByRole('button', { name: /View evidence and messages/ }));
    const panel = within(await screen.findByRole('dialog', { name: 'Dispute for UR-1' }));
    expect(await panel.findByText('It was fine when delivered')).toBeInTheDocument();
    expect(panel.getAllByRole('img').map((img) => img.src)).toEqual([
      'https://files/proof.jpg',
      'https://files/more.jpg',
    ]);
    expect(panel.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it.each([
    [
      'Split deposit',
      'Split deposit',
      /vendor gets ₹200 and the customer gets ₹300/,
      { vendorShare: 20000, customerShare: 30000 },
    ],
    ['Refund customer in full', 'Refund in full', /refunds everything/, { refundAll: true }],
  ])('asks before acting on a dispute: %s', async (button, confirm, warning, body) => {
    const calls = mockApi({ 'GET /admin/disputes': [dispute], 'PATCH /admin/disputes/d1/resolve': {} });
    const sent = () => calls.filter((c) => c.method === 'PATCH');
    open('disputes');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: button }));
    expect(within(screen.getByRole('dialog')).getByText(warning)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go back' }));
    expect(sent()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: button }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Photos checked');
    await user.click(dialog.getByRole('button', { name: confirm }));
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0].body).toEqual({ ...body, note: 'Photos checked' });
  });

  it('asks before releasing a payout', async () => {
    const payout = {
      id: 'p1',
      amount: 75000,
      stage: 'final',
      createdAt: '2026-12-01',
      vendorId: { businessName: 'Royal' },
      bookingId: { id: 'b1', bookingNo: 'UR-1', status: 'completed' },
    };
    const calls = mockApi({ 'GET /admin/payouts': [payout], 'POST /admin/payouts/b1/release': {} });
    const sent = () => calls.filter((c) => c.method === 'POST');
    open('payouts');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Release' }));
    expect(screen.getByRole('dialog', { name: 'Release ₹750 to Royal?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go back' }));
    expect(sent()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Release' }));
    await user.click(screen.getByRole('button', { name: 'Release payout' }));
    await waitFor(() => expect(sent()).toHaveLength(1));
  });
});
