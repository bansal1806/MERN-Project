import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationsBell from '../components/NotificationsBell';
import BrowsePage from '../pages/BrowsePage';
import ListingDetailPage from '../pages/ListingDetailPage';
import ProfilePage from '../pages/ProfilePage';
import VendorDashboardPage from '../pages/VendorDashboardPage';
import VendorOnboardingPage from '../pages/VendorOnboardingPage';
import { customer, mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({ connectSocket: () => ({ on() {}, off() {} }), disconnectSocket() {} }));

const bodyOf = (calls, method, path) => calls.find((c) => c.method === method && c.path === path)?.body;
const clear = (label) => fireEvent.change(screen.getByLabelText(label), { target: { value: '' } });

describe('notifications', () => {
  const items = [
    { id: 'n1', title: 'Booking confirmed', link: '/bookings/b1', read: false },
    { id: 'n2', title: 'Good news', read: false },
    { id: 'n3', title: 'Old message', link: '/quotes', read: true },
  ];
  const open = async (markRead = {}) => {
    const calls = mockApi({
      'GET /notifications': { httpStatus: 200, json: { success: true, data: items, meta: { unreadCount: 2 } } },
      'PATCH /notifications/n1/read': markRead,
      'PATCH /notifications/n2/read': markRead,
    });
    renderPage(<NotificationsBell />, { path: '/browse', route: '/browse' });
    await screen.findByText('2');
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    return calls;
  };
  const reads = (calls) => calls.filter((c) => c.method === 'PATCH').map((c) => c.path);

  it('become read one at a time, and those without a link stay on the page', async () => {
    const calls = await open();
    const item = screen.getByRole('button', { name: /Good news/ });
    expect(item).toHaveClass('unread');
    fireEvent.click(item);
    expect(item).not.toHaveClass('unread');
    expect(screen.getByText('1')).toBeInTheDocument();
    fireEvent.click(item);
    await waitFor(() => expect(reads(calls)).toEqual(['/notifications/n2/read']));
    expect(screen.getByRole('link', { name: /Booking confirmed/ })).toHaveClass('unread');
    expect(document.querySelector('a[href="#"]')).toBeNull();
  });

  it('open their page when they have a link', async () => {
    const calls = await open();
    fireEvent.click(screen.getByRole('link', { name: /Booking confirmed/ }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
    expect(reads(calls)).toEqual(['/notifications/n1/read']);
  });

  it('do not send another request when already read', async () => {
    const calls = await open();
    fireEvent.click(screen.getByRole('link', { name: /Old message/ }));
    expect(reads(calls)).toEqual([]);
  });

  it('go back to unread if saving fails', async () => {
    await open({ httpStatus: 500, json: { success: false } });
    fireEvent.click(screen.getByRole('button', { name: /Good news/ }));
    expect(await screen.findByText(/Could not update your notifications/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Good news/ })).toHaveClass('unread'));
  });
});

describe('clearing saved details', () => {
  it('removes the profile photo, phone number and billing details', async () => {
    const me = { ...customer, phone: '+919812312399', avatarUrl: 'https://files/me.jpg', addresses: [] };
    const organisation = {
      name: 'Audit College',
      type: 'college',
      gstin: '08ABCDE1234F1Z5',
      billingAddress: 'Old road',
      billingEmail: 'bills@example.com',
    };
    const calls = mockApi({
      'GET /users/me': me,
      'PATCH /users/me': {},
      'GET /organisations/me': organisation,
      'PATCH /organisations/me': {},
    });
    renderPage(<ProfilePage />, { path: '/profile', route: '/profile' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    clear('Mobile');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() =>
      expect(bodyOf(calls, 'PATCH', '/users/me')).toEqual({ name: me.name, phone: null, avatarUrl: null }),
    );

    await screen.findByLabelText('GSTIN');
    for (const label of ['GSTIN', 'Billing address', 'Billing email']) clear(label);
    await user.click(screen.getByRole('button', { name: 'Update organisation' }));
    await waitFor(() =>
      expect(bodyOf(calls, 'PATCH', '/organisations/me')).toEqual({
        name: 'Audit College',
        type: 'college',
        gstin: null,
        billingAddress: null,
        billingEmail: null,
      }),
    );
  });

  it('only asks to remove details that were saved', async () => {
    const calls = mockApi({
      'GET /users/me': { ...customer, addresses: [] },
      'PATCH /users/me': {},
      'GET /organisations/me': { name: 'Audit College', type: 'college', billingAddress: 'Old road' },
      'PATCH /organisations/me': {},
    });
    renderPage(<ProfilePage />, { path: '/profile', route: '/profile' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(bodyOf(calls, 'PATCH', '/users/me')).toEqual({ name: customer.name }));

    await screen.findByLabelText('GSTIN');
    clear('Billing address');
    await user.click(screen.getByRole('button', { name: 'Update organisation' }));
    await waitFor(() =>
      expect(bodyOf(calls, 'PATCH', '/organisations/me')).toEqual({
        name: 'Audit College',
        type: 'college',
        billingAddress: null,
      }),
    );
  });

  it('leaves out empty billing details when creating an organisation', async () => {
    const calls = mockApi({
      'GET /users/me': { ...customer, addresses: [] },
      'GET /organisations/me': { httpStatus: 404, json: { success: false } },
      'POST /organisations': {},
    });
    renderPage(<ProfilePage />, { path: '/profile', route: '/profile' });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Organisation name'), 'New Society');
    await user.click(screen.getByRole('button', { name: 'Create organisation' }));
    await waitFor(() =>
      expect(bodyOf(calls, 'POST', '/organisations')).toEqual({ name: 'New Society', type: 'college' }),
    );
  });

  it('removes a shop logo and an old UPI ID', async () => {
    const calls = mockApi({
      'GET /vendors/me': {
        id: 'v1',
        status: 'approved',
        businessName: 'Royal',
        serviceRadiusKm: 20,
        address: 'Raja Park',
        logoUrl: 'https://files/logo.jpg',
        payout: { upiId: 'old@okhdfc', bankLast4: '1234' },
      },
      'GET /categories': [],
      'GET /vendor/bookings': [],
      'PATCH /vendors/me': {},
    });
    renderPage(<VendorDashboardPage />, {
      path: '/vendor/*',
      route: '/vendor/profile',
      user: { id: 'u2', role: 'vendor' },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    clear('UPI id for payouts');
    await user.click(screen.getByRole('button', { name: 'Save shop profile' }));
    await waitFor(() =>
      expect(bodyOf(calls, 'PATCH', '/vendors/me')).toMatchObject({
        logoUrl: null,
        payout: { upiId: null, bankLast4: '1234' },
      }),
    );
  });

  it('shows the saved GSTIN and payout details when a vendor reapplies', async () => {
    mockApi({
      'GET /vendors/me': {
        id: 'v1',
        status: 'rejected',
        businessName: 'Gita Tents',
        vendorType: ['tent'],
        gstin: '08ABCDE1234F1Z5',
        payout: { upiId: 'gita@okhdfc', bankLast4: '4321' },
      },
    });
    renderPage(<VendorOnboardingPage />, { path: '/vendor/onboarding', route: '/vendor/onboarding' });
    expect(await screen.findByLabelText('GSTIN (optional)')).toHaveValue('08ABCDE1234F1Z5');
    expect(screen.getByLabelText('UPI id')).toHaveValue('gita@okhdfc');
    expect(screen.getByLabelText('Bank account (last 4 digits)')).toHaveValue('4321');
  });
});

describe('asking for a quote', () => {
  const service = {
    id: 's1',
    type: 'service',
    title: 'Catering team',
    priceFrom: 100,
    priceTo: 200,
    priceUnit: 'per_event',
    images: [],
  };
  const people = [
    ['visitors', null, true],
    ['customers', customer, true],
    ['vendors', { id: 'v', role: 'vendor' }, false],
    ['admins', { id: 'a', role: 'admin' }, false],
  ];

  it.each(people)('is offered only to people who can use it: %s', async (name, user, allowed) => {
    mockApi({
      'GET /categories': [],
      'GET /listings': [service],
      'GET /listings/s1': service,
      'GET /listings/s1/reviews': [],
      'GET /listings/s1/availability': { days: [] },
    });
    const check = async (linkName) => {
      await screen.findByRole('heading', { name: 'Catering team' });
      expect(screen.queryAllByRole('link', { name: linkName })).toHaveLength(allowed ? 1 : 0);
      expect(screen.queryAllByText('Only customers can request quotes.')).toHaveLength(allowed ? 0 : 1);
    };
    const browse = renderPage(<BrowsePage />, { path: '/browse', route: '/browse', user });
    await check('Request a quote');
    browse.unmount();
    renderPage(<ListingDetailPage />, { path: '/listings/:id', route: '/listings/s1', user });
    await check(/Post a requirement/);
  });
});
