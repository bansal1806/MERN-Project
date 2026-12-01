import { test, expect } from '@playwright/test';
import { login, logout, PASSWORD } from './helpers';

const API = 'http://localhost:5055/api/v1';
const dayFrom = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

async function call(request, method, path, data) {
  const response = await request.fetch(`${API}${path}`, { method, data });
  return { status: response.status(), ...(await response.json()) };
}

async function signedIn(browser, email) {
  const context = await browser.newContext();
  await call(context.request, 'POST', '/auth/login', { email, password: PASSWORD });
  return context;
}

test.describe.configure({ mode: 'serial' });

test('a vendor can cancel an accepted booking, and errors are always visible', async ({ page, browser }) => {
  const buyer = await signedIn(browser, 'aarav@utsavrent.in');
  const listing = (await call(buyer.request, 'GET', '/listings?q=Pastel')).data[0];
  const me = (await call(buyer.request, 'GET', '/users/me')).data;
  const cart = await call(buyer.request, 'PUT', '/cart', {
    items: [{ listingId: listing.id, qty: 1 }],
    startDate: dayFrom(80),
    days: 2,
    eventAddressId: me.addresses[0].id,
  });
  expect(cart.status).toBe(200);
  const checkout = (await call(buyer.request, 'POST', '/bookings/checkout', {})).data;
  await call(buyer.request, 'POST', '/payments/dev/simulate', { orderId: checkout.razorpayOrder.id });
  const { id, bookingNo } = checkout.bookings[0];

  await page.setViewportSize({ width: 1280, height: 600 });
  await login(page, 'royal@utsavrent.in');
  await page.goto('/vendor/orders');
  const order = page.locator('.panel-box', { hasText: bookingNo });
  await expect(order.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);
  await order.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('Booking accepted.')).toBeVisible();

  const headerBottom = () => page.locator('.app-header').evaluate((h) => h.getBoundingClientRect().bottom + 14);
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 600 });
    await page.reload();
    await order.getByRole('button', { name: 'Mark delivered' }).click();
    const error = page.locator('.banner-error').first();
    await expect(error).toContainText('Upload at least 3 delivery photos');
    await expect(error).toBeInViewport({ ratio: 1 });
    expect((await error.boundingBox()).y).toBeGreaterThanOrEqual(await headerBottom());
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await order.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Our truck broke down');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText(/Booking cancelled\. The customer is refunded/)).toBeVisible();
  await expect(order).toContainText('cancelled');

  const booking = (await call(buyer.request, 'GET', `/bookings/${id}`)).data;
  expect(booking.cancellation).toMatchObject({ by: 'vendor', reason: 'Our truck broke down', creditAmount: 20000 });
  expect(booking.cancellation.refundAmount).toBe(booking.amounts.total);
  await buyer.close();
});

test('a vendor can block and unblock a day', async ({ page }) => {
  await login(page, 'royal@utsavrent.in');
  await page.goto('/vendor/calendar');
  const day = page.locator('.calendar-day').nth(24);
  const before = await day.textContent();
  await day.click();
  await expect(page.getByRole('button', { name: 'Unblock days' })).toBeDisabled();
  await page.getByRole('button', { name: 'Block 1 day' }).click();
  await expect(day).toContainText('blocked');
  await day.click();
  await page.getByRole('button', { name: 'Unblock 1 day' }).click();
  await expect(page.getByText('1 day unblocked.')).toBeVisible();
  await expect(day).toHaveText(before);
});

test('only an admin can end an admin pause', async ({ page }) => {
  const title = 'Royal Carved Wooden Wedding Mandap';
  const row = page.locator('.list-row', { hasText: title });
  const visible = async () =>
    (await call(page.request, 'GET', '/listings?limit=48')).data.some((item) => item.title === title);

  await login(page, 'admin@utsavrent.in');
  await page.goto('/admin/listings');
  await page.getByLabel('Listing status').selectOption('active');
  await row.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Please add clearer photos');
  await page.getByRole('button', { name: 'Pause listing' }).click();
  await expect(row).toHaveCount(0);
  expect(await visible()).toBe(false);

  await logout(page);
  await login(page, 'royal@utsavrent.in');
  await page.goto('/vendor/listings');
  await expect(row).toContainText('Paused by our team: Please add clearer photos');
  await expect(row.getByRole('button', { name: 'Resume' })).toHaveCount(0);

  await logout(page);
  await login(page, 'admin@utsavrent.in');
  await page.goto('/admin/listings');
  await page.getByLabel('Listing status').selectOption('paused');
  await expect(row).toContainText('Paused by an admin.');
  await row.getByRole('button', { name: 'Make live' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Make live' }).click();
  await expect(row).toHaveCount(0);
  expect(await visible()).toBe(true);
});

test('an admin can edit coupons, see a PAN, and cannot delete the last admin account', async ({ page, browser }) => {
  const code = `E2E${String(Date.now()).slice(-8)}`;
  await login(page, 'admin@utsavrent.in');
  await page.goto('/admin/coupons');
  await page.getByLabel('Code').fill(code);
  await page.getByLabel('Percent', { exact: true }).fill('10');
  await page.getByLabel('Total uses').fill('5');
  await page.getByRole('button', { name: 'Create coupon' }).click();
  const row = page.locator('.list-row', { hasText: code });
  await row.getByRole('button', { name: 'Switch off' }).click();
  await row.getByRole('button', { name: 'Switch on' }).click();
  await expect(row).toContainText('active');
  await row.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('heading', { name: `Edit ${code}` })).toBeInViewport();
  await page.getByLabel('Percent', { exact: true }).fill('25');
  await page.getByLabel('Total uses').fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).toContainText('25% off');
  await expect(row).toContainText('Used 0');
  await expect(row).not.toContainText('0/5');
  await page.reload();
  await expect(row).toContainText('25% off');

  const pending = await signedIn(browser, 'shreeram@utsavrent.in');
  const current = (await call(pending.request, 'GET', '/vendors/me')).data;
  const applied = await call(pending.request, 'POST', '/vendors/apply', {
    businessName: current.businessName,
    vendorType: ['tent'],
    address: 'Sodala, Jaipur',
    location: { lng: 75.77, lat: 26.9 },
    pan: 'ABCDE1234F',
  });
  expect(applied.status).toBe(200);
  await pending.close();
  await page.goto('/admin/vendors');
  await expect(page.locator('.panel-box', { hasText: current.businessName })).toContainText('PAN XXXXXX234F');

  await page.goto('/profile');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await expect(page.getByText(/You are the only admin who can log in/)).toBeInViewport();
  expect((await call(page.request, 'GET', '/auth/me')).data.user.role).toBe('admin');
});

test('browsing uses the saved address, and customers can switch back', async ({ page }) => {
  await login(page, 'priya@utsavrent.in');
  await expect(page.getByText(/of your saved address \(Home\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Use central Jaipur' }).click();
  await expect(page.getByText(/of central Jaipur/)).toBeVisible();
  await page.getByRole('button', { name: 'Use my saved address' }).click();

  await page.goto('/profile');
  await page.getByLabel('Full name').fill('Priya S Sharma');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('.user-chip')).toContainText('Priya S Sharma');
  await page.getByLabel('Full name').fill('Priya Sharma');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('.user-chip')).toContainText('Priya Sharma');
});

test('items with a minimum rental period cannot be added for fewer days', async ({ page, browser }) => {
  const vendor = await signedIn(browser, 'royal@utsavrent.in');
  const admin = await signedIn(browser, 'admin@utsavrent.in');
  const category = (await call(vendor.request, 'GET', '/categories')).data[0];
  const title = `Long hire stage ${Date.now()}`;
  const listing = (
    await call(vendor.request, 'POST', '/vendor/listings', {
      type: 'rental',
      categoryId: category.id,
      title,
      quantity: 2,
      pricePerDay: 10000,
      minDays: 3,
      maxDays: 6,
    })
  ).data;
  const status = (value) => call(admin.request, 'PATCH', `/admin/listings/${listing.id}/status`, { status: value });
  await status('active');

  await page.goto('/browse');
  await page.getByLabel('Search listings').fill(title);
  await expect(page.locator('.product-card')).toHaveCount(1);
  await expect(page.locator('.product-card')).toContainText('Minimum 3 days');
  await page.getByRole('link', { name: title }).last().click();
  const add = page.getByRole('button', { name: /Add to Cart/ });
  await expect(page.getByText(/rented for 3 to 6 days/)).toBeVisible();
  await expect(add).toBeDisabled();
  await page.getByRole('button', { name: 'Use 3 days' }).click();
  await expect(add).toBeEnabled();
  await expect(page.getByLabel('Days')).toHaveValue('3');

  await status('rejected');
  await vendor.close();
  await admin.close();
});

test('customers can still report a service problem the next day', async ({ page, browser }) => {
  const buyer = await signedIn(browser, 'aarav@utsavrent.in');
  const vendor = await signedIn(browser, 'pinkcity@utsavrent.in');
  const posted = await call(buyer.request, 'POST', '/requirements', {
    eventType: 'Next day report',
    eventDate: dayFrom(3),
    location: { lng: 75.8243, lat: 26.8549 },
    address: 'Malviya Nagar, Jaipur',
  });
  const quote = await call(vendor.request, 'POST', `/requirements/${posted.data.requirement.id}/quotes`, {
    amount: 500000,
  });
  const { booking, razorpayOrder } = (
    await call(buyer.request, 'POST', `/quotes/${quote.data.id}/accept`, { payment: 'full' })
  ).data;
  await call(buyer.request, 'POST', '/payments/dev/simulate', { orderId: razorpayOrder.id });
  expect((await call(vendor.request, 'POST', `/vendor/bookings/${booking.id}/deliver`, {})).status).toBe(200);
  expect((await call(buyer.request, 'POST', `/bookings/${booking.id}/confirm-delivery`)).status).toBe(200);
  await vendor.close();
  await buyer.close();

  await login(page, 'aarav@utsavrent.in');
  const report = page.getByRole('button', { name: 'Report a problem' });
  const openAfter = async (hours) => {
    await page.clock.setFixedTime(new Date(Date.now() + hours * 3600 * 1000));
    await page.goto(`/bookings/${booking.id}`);
    await expect(page.getByText(booking.bookingNo)).toBeVisible();
  };
  await openAfter(24);
  await expect(page.getByText(/Report it by/)).toBeVisible();
  await report.click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await openAfter(49);
  await expect(report).toHaveCount(0);
});
