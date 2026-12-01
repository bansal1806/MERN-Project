import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminPage from '../pages/AdminPage';
import { mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({ connectSocket: () => ({ on() {}, off() {} }), disconnectSocket() {} }));

const vendor = { id: 'v1', businessName: 'Shree Ram', vendorType: ['tent'], status: 'pending', userId: {} };
const kyc = {
  expiresInSeconds: 300,
  docs: [{ kind: 'pan', url: 'https://files/pan', verified: false }],
  missingForApproval: ['pan'],
};
const openKyc = async (user) => user.click(await screen.findByRole('button', { name: 'Review KYC' }));

const actions = [
  {
    name: 'block a user',
    tab: 'users',
    routes: { 'GET /admin/users': [{ id: 'u9', name: 'Rohit', role: 'customer', isBlocked: false }] },
    button: 'Block',
    confirm: 'Block user',
    call: 'PATCH /admin/users/u9/status',
    body: { isBlocked: true },
  },
  {
    name: 'reject a listing',
    tab: 'listings',
    routes: {
      'GET /admin/listings': [{ id: 'l1', title: 'Sofa', type: 'rental', status: 'pending_review', images: [] }],
    },
    button: 'Reject',
    confirm: 'Reject listing',
    call: 'PATCH /admin/listings/l1/status',
    body: { status: 'rejected' },
  },
  {
    name: 'reject a vendor',
    tab: 'vendors',
    routes: { 'GET /admin/vendors': [vendor], 'GET /admin/vendors/v1/kyc': kyc },
    open: openKyc,
    button: 'Reject',
    confirm: 'Reject vendor',
    call: 'PATCH /admin/vendors/v1/status',
    body: { status: 'rejected' },
  },
  {
    name: 'mark a KYC document as not valid',
    tab: 'vendors',
    routes: { 'GET /admin/vendors': [vendor], 'GET /admin/vendors/v1/kyc': kyc },
    open: openKyc,
    button: 'Invalid',
    confirm: 'Mark as not valid',
    call: 'PATCH /admin/vendors/v1/kyc/pan',
    body: { verified: false },
  },
  {
    name: 'record an ops check',
    tab: 'bookings',
    routes: {
      'GET /admin/bookings': [
        { id: 'b1', bookingNo: 'UR-1', items: [], status: 'confirmed', amounts: {}, opsCheck: { required: true } },
      ],
    },
    button: 'Ops check',
    confirm: 'Record check',
    call: 'POST /admin/bookings/b1/ops-check',
    body: {},
  },
];

describe('admin pop-ups', () => {
  it.each(actions)('does nothing on cancel, then acts on confirm: $name', async (action) => {
    const calls = mockApi({ ...action.routes, [action.call]: {} });
    renderPage(<AdminPage />, { path: '/admin/*', route: `/admin/${action.tab}`, user: { id: 'a1', role: 'admin' } });
    const user = userEvent.setup();
    const sent = () => calls.filter((c) => `${c.method} ${c.path}` === action.call);

    await action.open?.(user);
    await user.click(await screen.findByRole('button', { name: action.button }));
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'A typed reason');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Go back' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: action.button }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('textbox')).toHaveValue('');
    await user.click(within(dialog).getByRole('button', { name: action.confirm }));
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0].body).toEqual(action.body);
  });
});
