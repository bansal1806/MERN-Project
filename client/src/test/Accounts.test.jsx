import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import AdminPage from '../pages/AdminPage';
import VendorApplyPage from '../pages/VendorApplyPage';
import { AuthContext, CartContext } from '../context/contexts';
import { UiProvider } from '../context/UiContext';
import { afterLogin, homeFor } from '../utils/home';
import { mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({ connectSocket: () => ({ on() {}, off() {} }), disconnectSocket() {} }));

const admin = { id: 'a1', role: 'admin' };

describe('where people go after logging in', () => {
  it('depends only on their account', () => {
    expect(homeFor({ role: 'customer' })).toBe('/browse');
    expect(homeFor({ role: 'admin' })).toBe('/admin');
    expect(homeFor({ role: 'vendor', vendorStatus: 'approved' })).toBe('/vendor');
    expect(homeFor({ role: 'vendor', vendorStatus: 'pending' })).toBe('/vendor/onboarding');
  });

  it('never sends anyone to another website', () => {
    expect(afterLogin({ role: 'customer' }, '/cart')).toBe('/cart');
    expect(afterLogin({ role: 'admin' }, '/cart')).toBe('/admin');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', null]) {
      expect(afterLogin({ role: 'customer' }, bad)).toBe('/browse');
    }
  });
});

describe('vendor application form', () => {
  it('asks what they offer, sends the details and confirms', async () => {
    const calls = mockApi({ 'POST /vendors/applications': { message: 'Thanks' } });
    renderPage(<VendorApplyPage />, { path: '/become-a-vendor', route: '/become-a-vendor', user: null });
    const user = userEvent.setup();

    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Full name'), 'Kavya Joshi');
    await user.type(screen.getByLabelText('Mobile number'), '9829012345');
    await user.type(screen.getByLabelText('Email address'), 'kavya@example.com');
    await user.type(screen.getByLabelText('Business name'), 'Kavya Lights');
    await user.type(screen.getByLabelText('Business address'), 'Raja Park, Jaipur');
    expect(screen.getByRole('checkbox')).toBeRequired();
    await user.click(screen.getByRole('checkbox'));

    await user.click(screen.getByRole('button', { name: 'Send application' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one thing you offer.');
    expect(calls).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Sound & Light' }));
    expect(screen.getByRole('button', { name: 'Sound & Light' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Send application' }));

    expect(await screen.findByRole('heading', { name: 'Application received' })).toBeInTheDocument();
    expect(calls[0].body).toEqual({
      name: 'Kavya Joshi',
      phone: '9829012345',
      email: 'kavya@example.com',
      businessName: 'Kavya Lights',
      address: 'Raja Park, Jaipur',
      vendorType: ['sound_light'],
      consent: true,
    });
  });

  it('sends vendors to their own pages instead', () => {
    renderPage(<VendorApplyPage />, {
      path: '/become-a-vendor',
      route: '/become-a-vendor',
      user: { id: 'v1', role: 'vendor' },
    });
    expect(screen.getByText('Navigated away')).toBeInTheDocument();
  });
});

describe('admin applications page', () => {
  const application = {
    id: 'ap1',
    name: 'Kavya Joshi',
    businessName: 'Kavya Lights',
    email: 'kavya@example.com',
    phone: '+919829012345',
    vendorType: ['sound_light'],
    address: 'Raja Park, Jaipur',
    status: 'new',
    createdAt: '2026-12-01T06:00:00.000Z',
  };
  const credentials = { email: application.email, password: 'Temp2pass3word' };
  const open = () => renderPage(<AdminPage />, { path: '/admin/*', route: '/admin/applications', user: admin });

  it('creates an account only after confirming, then shows the password once', async () => {
    let waiting = [application];
    const calls = mockApi({
      'GET /admin/vendor-applications': () => waiting,
      'POST /admin/vendor-applications/ap1/account': () => {
        waiting = [];
        return { application, credentials };
      },
    });
    const created = () => calls.filter((c) => c.method === 'POST');
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Create account' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Go back' }));
    expect(created()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Vendor login details' });
    expect(created()).toHaveLength(1);
    expect(within(dialog).getByText(credentials.password)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Copy details' }));
    expect(await within(dialog).findByText('Login details copied.')).toBeInTheDocument();
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain(`Email: ${credentials.email}`);
    expect(copied).toContain(`Temporary password: ${credentials.password}`);

    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByText(credentials.password)).not.toBeInTheDocument();
    expect(await screen.findByText('Nothing here')).toBeInTheDocument();
  });

  it.each([
    ['Mark as contacted', 'Mark as contacted', 'contacted'],
    ['Reject', 'Reject application', 'rejected'],
  ])('does nothing on cancel, then saves the note: %s', async (button, confirm, status) => {
    const calls = mockApi({
      'GET /admin/vendor-applications': [application],
      'PATCH /admin/vendor-applications/ap1': {},
    });
    const sent = () => calls.filter((c) => c.method === 'PATCH');
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: button }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Go back' }));
    expect(sent()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: button }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Called today');
    await user.click(within(dialog).getByRole('button', { name: confirm }));
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0].body).toEqual({ status, note: 'Called today' });
  });

  it('offers a replacement password only while it is still temporary', async () => {
    mockApi({
      'GET /admin/vendor-applications': [
        { ...application, status: 'account_created', canReplacePassword: true },
        { ...application, id: 'ap2', status: 'account_created', canReplacePassword: false },
      ],
      'POST /admin/vendor-applications/ap1/password': { application, credentials },
    });
    open();
    const user = userEvent.setup();

    const replace = await screen.findAllByRole('button', { name: 'Replace temporary password' });
    expect(replace).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Create account' })).not.toBeInTheDocument();
    await user.click(replace[0]);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Replace password' }));
    expect(await screen.findByText(credentials.password)).toBeInTheDocument();
  });
});

describe('temporary passwords', () => {
  it('must be changed before any other page opens', async () => {
    const calls = mockApi({ 'PATCH /users/me/password': { message: 'Password changed' } });
    const saveSession = vi.fn();
    const vendor = { id: 'v1', name: 'Kavya', email: 'k@e.in', role: 'vendor', mustChangePassword: true };
    render(
      <AuthContext.Provider value={{ user: vendor, loading: false, saveSession, logout: vi.fn() }}>
        <CartContext.Provider value={{ items: [], count: 0 }}>
          <UiProvider>
            <MemoryRouter initialEntries={['/vendor']}>
              <App />
            </MemoryRouter>
          </UiProvider>
        </CartContext.Provider>
      </AuthContext.Provider>,
    );

    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vendor desk/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    type('Temporary password', 'Temp2pass3word');
    type('New password', 'my-own-password');
    type('Repeat new password', 'different-one');
    save();
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match');
    expect(calls).toHaveLength(0);

    type('Repeat new password', 'my-own-password');
    save();
    await waitFor(() => expect(saveSession).toHaveBeenCalledWith({ ...vendor, mustChangePassword: false }));
    expect(calls[0].body).toEqual({ currentPassword: 'Temp2pass3word', newPassword: 'my-own-password' });
  });
});
