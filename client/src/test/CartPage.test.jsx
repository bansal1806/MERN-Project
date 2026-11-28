import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CartPage from '../pages/CartPage';
import { mockApi, renderPage } from './helpers';

vi.mock('../services/socket', () => ({ connectSocket: () => ({ on() {}, off() {} }), disconnectSocket() {} }));

const cartItem = {
  listingId: 'l1',
  title: 'Chiavari chair',
  image: 'https://img/chair.jpg',
  pricePerDay: 6000,
  depositPerUnit: 10000,
  bulkPricing: [{ minQty: 50, pricePerDay: 5000 }],
  maxQty: 200,
  qty: 60,
};

const preview = (couponError) => ({
  vendors: [
    {
      vendorId: 'v1',
      businessName: 'Royal Decorators',
      days: 2,
      amounts: { rent: 600000, deliveryFee: 50000, setupFee: 0 },
    },
  ],
  totals: {
    rent: 600000,
    deliveryFee: 50000,
    setupFee: 0,
    protectionFee: 30000,
    convenienceFee: 12000,
    gst: 7560,
    deposit: 600000,
    discount: 0,
    creditUsed: 0,
    total: 1299560,
  },
  creditBalance: 0,
  couponError,
});

const me = { id: 'u1', addresses: [{ id: 'a1', label: 'Venue', line1: 'JKLU campus', pincode: '302026' }] };

describe('CartPage checkout summary', () => {
  it('shows the server price breakdown and the bulk price for the line', async () => {
    const calls = mockApi({ 'GET /users/me': me, 'PUT /cart': () => preview() });
    renderPage(<CartPage />, {
      path: '/cart',
      route: '/cart',
      cart: { items: [cartItem], setQty: vi.fn(), clear: vi.fn() },
    });

    expect(await screen.findByText('₹12,996')).toBeInTheDocument();
    const summary = screen.getByText('Total payable').closest('.summary');
    expect(within(summary).getByText('Refundable deposit').nextSibling).toHaveTextContent('₹6,000');
    expect(within(summary).getByText('Damage protection').nextSibling).toHaveTextContent('₹300');
    expect(screen.getByText(/₹50\/day/)).toHaveTextContent('(bulk price)');

    const put = calls.find((c) => c.method === 'PUT' && c.path === '/cart');
    expect(put.body).toMatchObject({ items: [{ listingId: 'l1', qty: 60 }], eventAddressId: 'a1', protection: true });
    expect(screen.getByRole('button', { name: /pay with razorpay/i })).toBeEnabled();
  });

  it('reports a bad coupon from the server', async () => {
    mockApi({
      'GET /users/me': me,
      'PUT /cart': (body) => preview(body.couponCode ? { message: 'This coupon has expired' } : undefined),
    });
    renderPage(<CartPage />, {
      path: '/cart',
      route: '/cart',
      cart: { items: [cartItem], setQty: vi.fn(), clear: vi.fn() },
    });
    const user = userEvent.setup();

    await screen.findByText('₹12,996');
    await user.type(screen.getByLabelText('Coupon code'), 'old10');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('This coupon has expired')).toBeInTheDocument();
  });

  it('blocks payment until an event address exists', async () => {
    mockApi({ 'GET /users/me': { id: 'u1', addresses: [] }, 'PUT /cart': () => preview() });
    renderPage(<CartPage />, {
      path: '/cart',
      route: '/cart',
      cart: { items: [cartItem], setQty: vi.fn(), clear: vi.fn() },
    });

    expect(await screen.findByText(/before paying/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /pay with razorpay/i })).toBeDisabled());
  });

  it('shows the empty state with no items', () => {
    mockApi({ 'GET /users/me': me });
    renderPage(<CartPage />, { path: '/cart', route: '/cart', cart: { items: [], setQty: vi.fn(), clear: vi.fn() } });
    expect(screen.getByText('Your Rental Cart is Empty')).toBeInTheDocument();
  });
});
