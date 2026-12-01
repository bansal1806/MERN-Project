import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminPage from '../pages/AdminPage';
import BookingsPage from '../pages/BookingsPage';
import BrowsePage from '../pages/BrowsePage';
import ListingDetailPage from '../pages/ListingDetailPage';
import VendorDashboardPage from '../pages/VendorDashboardPage';
import { daysFromToday } from '../utils/format';
import { customer, mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({
  connectSocket: () => ({ on() {}, off() {} }),
  disconnectSocket() {},
  joinThread() {},
}));

const HOUR = 3600 * 1000;
const admin = (tab) =>
  renderPage(<AdminPage />, { path: '/admin/*', route: `/admin/${tab}`, user: { id: 'a1', role: 'admin' } });
const vendorDesk = (tab) =>
  renderPage(<VendorDashboardPage />, {
    path: '/vendor/*',
    route: `/vendor/${tab}`,
    user: { id: 'u2', role: 'vendor' },
  });
const vendorApi = (routes) =>
  mockApi({
    'GET /vendors/me': { id: 'v1', status: 'approved', businessName: 'Royal', serviceRadiusKm: 20 },
    'GET /categories': [],
    'GET /vendor/bookings': [],
    ...routes,
  });
const sent = (calls, method, path) => calls.filter((c) => c.method === method && c.path === path);

describe('vendor orders', () => {
  const booking = { id: 'b1', bookingNo: 'UR-7', status: 'confirmed', items: [], amounts: {}, customer: {} };
  const scroll = vi.fn();

  beforeEach(() => {
    scroll.mockClear();
    Element.prototype.scrollIntoView = scroll;
  });
  afterEach(() => {
    delete Element.prototype.scrollIntoView;
  });

  it('can cancel an accepted booking, but only with a reason', async () => {
    const calls = vendorApi({ 'GET /vendor/bookings': [booking], 'POST /bookings/b1/cancel': {} });
    vendorDesk('orders');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    expect(within(screen.getByRole('dialog')).getByText(/adds a strike/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep booking' }));
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Cancel booking' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('at least 3 characters');
    expect(sent(calls, 'POST', '/bookings/b1/cancel')).toHaveLength(0);

    await user.type(dialog.getByRole('textbox'), 'Truck broke down');
    await user.click(dialog.getByRole('button', { name: 'Cancel booking' }));
    await waitFor(() => expect(sent(calls, 'POST', '/bookings/b1/cancel')).toHaveLength(1));
    expect(sent(calls, 'POST', '/bookings/b1/cancel')[0].body).toEqual({ reason: 'Truck broke down' });
  });

  it.each(['pending_vendor', 'delivered', 'completed'])('cannot cancel a %s booking', async (status) => {
    vendorApi({ 'GET /vendor/bookings': [{ ...booking, status }] });
    vendorDesk('orders');
    expect(await screen.findByText('UR-7')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
  });

  it('scrolls to the error each time an action fails', async () => {
    vendorApi({
      'GET /vendor/bookings': [booking],
      'POST /vendor/bookings/b1/deliver': {
        httpStatus: 400,
        json: { success: false, error: { message: 'Upload at least 3 delivery photos' } },
      },
    });
    vendorDesk('orders');
    const user = userEvent.setup();
    for (const times of [1, 2]) {
      await user.click(await screen.findByRole('button', { name: 'Mark delivered' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Upload at least 3 delivery photos');
      await waitFor(() => expect(scroll).toHaveBeenCalledTimes(times));
    }
    expect(scroll.mock.contexts.at(-1)).toBe(screen.getByRole('alert'));
  });
});

describe('vendor calendar', () => {
  it('blocks free days and unblocks blocked days separately', async () => {
    const calls = vendorApi({
      'GET /vendor/listings': [{ id: 'l1', type: 'rental', title: 'Chairs' }],
      'GET /vendor/listings/l1/availability': {
        days: [
          { date: '2027-01-01', free: 5, blocked: 0, booked: 0 },
          { date: '2027-01-02', free: 0, blocked: 5, booked: 0 },
          { date: '2027-01-03', free: 3, blocked: 2, booked: 0 },
        ],
      },
      'POST /vendor/listings/l1/blocks': [],
      'POST /vendor/listings/l1/blocks/remove': { removed: 2 },
    });
    vendorDesk('calendar');
    const user = userEvent.setup();
    const pick = async () => {
      for (const name of [/1 Jan 2027/, /2 Jan 2027/, /3 Jan 2027/])
        await user.click(await screen.findByRole('button', { name }));
    };

    await pick();
    await user.click(screen.getByRole('button', { name: 'Unblock 2 days' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Unblock days' })).toBeDisabled());
    expect(sent(calls, 'POST', '/vendor/listings/l1/blocks/remove')[0].body).toEqual({
      dates: ['2027-01-02', '2027-01-03'],
    });

    await pick();
    await user.click(screen.getByRole('button', { name: 'Block 1 day' }));
    await waitFor(() => expect(sent(calls, 'POST', '/vendor/listings/l1/blocks')).toHaveLength(1));
    expect(sent(calls, 'POST', '/vendor/listings/l1/blocks')[0].body.dates).toEqual(['2027-01-01']);
  });
});

describe('paused listings', () => {
  const listing = (id, pausedBy, extra) => ({
    id,
    title: `Item ${id}`,
    type: 'rental',
    status: 'paused',
    images: [],
    pausedBy,
    ...extra,
  });

  it('only let the vendor resume their own pauses, and show why the team paused one', async () => {
    const calls = vendorApi({
      'GET /vendor/listings': [
        listing('own', 'vendor'),
        listing('old'),
        listing('team', 'admin', { statusReason: 'Blurry photos' }),
        listing('rated', 'system'),
      ],
      'PATCH /vendor/listings/own': {},
    });
    vendorDesk('listings');
    const row = async (id) => within((await screen.findByText(`Item ${id}`)).closest('.list-row'));

    for (const id of ['team', 'rated'])
      expect((await row(id)).queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect((await row('team')).getByText(/Paused by our team: Blurry photos/)).toBeInTheDocument();
    expect((await row('old')).getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    await userEvent.setup().click((await row('own')).getByRole('button', { name: 'Resume' }));
    expect(await screen.findByText('Item own is live again.')).toBeInTheDocument();
    expect(sent(calls, 'PATCH', '/vendor/listings/own')[0].body).toEqual({ status: 'active' });
  });

  it('can be made live by an admin after confirming', async () => {
    const calls = mockApi({
      'GET /admin/listings': [listing('p1', 'vendor')],
      'PATCH /admin/listings/p1/status': {},
    });
    admin('listings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Make live' }));
    expect(within(screen.getByRole('dialog')).getByText(/Paused by the vendor/)).toBeInTheDocument();
    expect(sent(calls, 'PATCH', '/admin/listings/p1/status')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Make live' }));
    await waitFor(() =>
      expect(sent(calls, 'PATCH', '/admin/listings/p1/status')[0]?.body).toEqual({ status: 'active' }),
    );
  });

  it('ask the admin for a reason the vendor will see', async () => {
    const calls = mockApi({
      'GET /admin/listings': [{ ...listing('a1'), status: 'active' }],
      'PATCH /admin/listings/a1/status': {},
    });
    admin('listings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Pause' }));
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'Blurry photos');
    await user.click(screen.getByRole('button', { name: 'Pause listing' }));
    await waitFor(() =>
      expect(sent(calls, 'PATCH', '/admin/listings/a1/status')[0]?.body).toEqual({
        status: 'paused',
        reason: 'Blurry photos',
      }),
    );
  });
});

describe('admin coupons', () => {
  const coupon = {
    id: 'c1',
    code: 'DIWALI',
    type: 'flat',
    value: 50000,
    maxDiscount: 20000,
    minOrder: 100000,
    validTo: '2020-01-05T00:00:00.000Z',
    usageLimit: 10,
    usedCount: 2,
    perUserLimit: 1,
    isActive: false,
  };

  it('can be switched on, and say when they have expired', async () => {
    const calls = mockApi({ 'GET /admin/coupons': [coupon], 'PATCH /admin/coupons/c1': {} });
    admin('coupons');
    expect(await screen.findByText(/Expired\. Edit the end date/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Switch on' }));
    expect(await screen.findByText('DIWALI switched on.')).toBeInTheDocument();
    expect(sent(calls, 'PATCH', '/admin/coupons/c1')[0].body).toEqual({ isActive: true });
  });

  it('can be edited, including removing limits, and the edit can be cancelled', async () => {
    const calls = mockApi({ 'GET /admin/coupons': [coupon], 'PATCH /admin/coupons/c1': {} });
    admin('coupons');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Code')).toBeDisabled();
    expect(screen.getByLabelText('Amount (₹)')).toHaveValue(500);
    expect(screen.getByLabelText('Valid until')).toHaveValue('2020-01-05');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Code')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Create coupon' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    change('Amount (₹)', '750');
    for (const label of ['Max discount (₹)', 'Minimum order (₹)', 'Valid until', 'Total uses']) change(label, '');
    change('Uses per customer', '2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('DIWALI saved.')).toBeInTheDocument();
    expect(sent(calls, 'PATCH', '/admin/coupons/c1')[0].body).toEqual({
      type: 'flat',
      value: 75000,
      maxDiscount: null,
      minOrder: 0,
      validTo: null,
      usageLimit: null,
      perUserLimit: 2,
    });
  });
});

it('shows the saved PAN to admins', async () => {
  mockApi({
    'GET /admin/vendors': [
      { id: 'v1', businessName: 'Shree Ram', vendorType: [], status: 'pending', panMasked: 'XXXXXX234F' },
    ],
  });
  admin('vendors');
  expect(await screen.findByText(/PAN XXXXXX234F/)).toBeInTheDocument();
});

describe('reporting a problem', () => {
  const booking = (extra) => ({
    id: 'b1',
    bookingNo: 'UR-9',
    items: [],
    amounts: { total: 100 },
    status: 'in_use',
    startDate: '2026-01-01',
    endDate: '2026-01-01',
    ...extra,
  });
  const open = (data) => {
    mockApi({ 'GET /bookings': [booking(data)] });
    renderPage(<BookingsPage />, { path: '/bookings', route: '/bookings' });
  };
  const reportButton = () => screen.queryByRole('button', { name: 'Report a problem' });

  it('uses the deadline from the server', async () => {
    open({ source: 'quote', reportBy: new Date(Date.now() + 45 * HOUR).toISOString() });
    expect(await screen.findByText(/Report it by/)).toBeInTheDocument();
    await userEvent.setup().click(reportButton());
    const reasons = within(screen.getByLabelText('What went wrong?')).getAllByRole('option');
    expect(reasons.map((o) => o.value)).toEqual(['missing_item', 'quality']);
  });

  it('is not offered after the deadline', async () => {
    open({ reportBy: new Date(Date.now() - HOUR).toISOString() });
    expect(await screen.findByText('UR-9')).toBeInTheDocument();
    expect(reportButton()).not.toBeInTheDocument();
  });

  it('offers only "did not show up" when nothing was delivered', async () => {
    open({ status: 'confirmed', reportBy: null });
    await screen.findByText('UR-9');
    await userEvent.setup().click(reportButton());
    const reasons = within(screen.getByLabelText('What went wrong?')).getAllByRole('option');
    expect(reasons.map((o) => o.value)).toEqual(['no_show']);
  });
});

describe('browsing near a saved address', () => {
  const saved = { label: 'Home', location: { coordinates: [75.5, 26.5] } };
  const open = (user) => {
    mockApi({ 'GET /categories': [], 'GET /listings': [] });
    renderPage(<BrowsePage />, { path: '/browse', route: '/browse', user });
  };
  const lastSearch = () =>
    fetch.mock.calls
      .map(([url]) => url)
      .filter((url) => /\/listings\?/.test(url))
      .at(-1);

  it('searches from it, and lets customers switch to central Jaipur and back', async () => {
    open({ ...customer, addresses: [{ label: 'No map location' }, saved] });
    expect(await screen.findByText(/of your saved address \(Home\)/)).toBeInTheDocument();
    await waitFor(() => expect(lastSearch()).toMatch(/lat=26\.5&lng=75\.5/));
    fireEvent.click(screen.getByRole('button', { name: 'Use central Jaipur' }));
    expect(screen.getByText(/of central Jaipur/)).toBeInTheDocument();
    await waitFor(() => expect(lastSearch()).toMatch(/lat=26\.9124/));
    fireEvent.click(screen.getByRole('button', { name: 'Use my saved address' }));
    expect(screen.getByText(/of your saved address/)).toBeInTheDocument();
  });

  it.each([null, customer, { id: 'v', role: 'vendor', addresses: [saved] }])(
    'uses central Jaipur for everyone else',
    async (user) => {
      open(user);
      expect(await screen.findByText(/of central Jaipur/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Use my saved address' })).not.toBeInTheDocument();
    },
  );
});

describe('rental length limits', () => {
  const open = async (trip) => {
    const setTrip = vi.fn();
    mockApi({
      'GET /listings/l1': {
        id: 'l1',
        type: 'rental',
        title: 'Stage',
        quantity: 5,
        pricePerDay: 100,
        minDays: 3,
        maxDays: 5,
        images: [],
      },
      'GET /listings/l1/reviews': [],
      'GET /listings/l1/availability': { days: [{ free: 5 }] },
    });
    renderPage(<ListingDetailPage />, {
      path: '/listings/:id',
      route: '/listings/l1',
      cart: { trip, setTrip },
    });
    await screen.findByRole('heading', { name: 'Stage' });
    return setTrip;
  };
  const add = () => screen.getByRole('button', { name: /Add to Cart/ });

  it.each([
    [2, 3],
    [9, 5],
  ])('must be met before adding to the cart: %i days', async (days, allowed) => {
    const startDate = daysFromToday(5);
    const setTrip = await open({ startDate, days });
    expect(screen.getByText(/3 to 5 days/)).toBeInTheDocument();
    expect(add()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: `Use ${allowed} days` }));
    expect(add()).toBeEnabled();
    expect(setTrip).toHaveBeenLastCalledWith({ startDate, days: allowed });
    expect(screen.queryByText(/3 to 5 days/)).not.toBeInTheDocument();
  });
});
