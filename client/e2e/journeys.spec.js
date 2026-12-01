import { test, expect } from '@playwright/test';
import { login, logout, mockGeocode, PASSWORD } from './helpers';

const dayFrom = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

test('chosen dates follow the customer from browsing to the booking, even after logging in', async ({ page }) => {
  const start = dayFrom(40);
  await page.goto('/browse');
  await page.getByLabel('Event start date').fill(start);
  await page.getByLabel('Event end date').fill(dayFrom(42));
  await expect(page.getByRole('heading', { name: /Available for your dates/ })).toBeVisible();

  await page.getByRole('link', { name: 'Pastel Drape & Fairy Light Photo Booth' }).first().click();
  await expect(page.getByLabel('Start date', { exact: true })).toHaveValue(start);
  await expect(page.getByLabel('Days')).toHaveValue('3');
  await page.getByLabel('Days').fill('4');
  await page.getByRole('link', { name: 'Back to Catalog' }).click();
  await expect(page.getByLabel('Event start date')).toHaveValue(start);
  await expect(page.getByLabel('Event end date')).toHaveValue(dayFrom(43));

  await page.locator('.product-card', { hasText: 'Pastel Drape' }).getByRole('button', { name: 'Add to Cart' }).click();
  await page.getByTitle('View Cart').click();
  await expect(page).toHaveURL(/\/auth\?next=%2Fcart$/);
  await page.getByLabel(/email/i).fill('aarav@utsavrent.in');
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();

  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('heading', { name: 'Rental Cart (1)' })).toBeVisible();
  await expect(page.getByLabel('Start')).toHaveValue(start);
  await expect(page.getByLabel('Days')).toHaveValue('4');
  await page.reload();
  await expect(page.getByLabel('Start')).toHaveValue(start);

  const changed = dayFrom(50);
  await page.getByLabel('Start').fill(changed);
  await page.getByRole('button', { name: 'Pay with Razorpay' }).click();
  await expect(page.getByText(/Payment received/)).toBeVisible();
  const response = await page.request.get('http://localhost:5055/api/v1/bookings?limit=1');
  const [booking] = (await response.json()).data;
  expect(booking.startDate.slice(0, 10)).toBe(changed);
  expect(booking.endDate.slice(0, 10)).toBe(dayFrom(53));
  expect(await page.evaluate(() => localStorage.getItem('utsav_trip_v1'))).toBe('null');
});

test('dates that cannot be booked are corrected or explained', async ({ page }) => {
  await page.goto('/browse');
  const start = page.getByLabel('Event start date');
  const end = page.getByLabel('Event end date');
  await start.fill(dayFrom(10));
  await end.fill(dayFrom(12));
  await start.fill(dayFrom(20));
  await expect(end).toHaveValue(dayFrom(20));
  await end.fill(dayFrom(15));
  await expect(page.getByText(/end date can’t be before/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /Rentals near you/ })).toBeVisible();
  await page.getByRole('button', { name: 'Clear dates' }).click();
  await expect(start).toHaveValue('');

  await page.locator('.product-card a').first().click();
  await page.getByLabel('Start date', { exact: true }).fill('');
  await expect(page.getByText(/Choose a start date/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Add to Cart/ })).toBeDisabled();
});

test('a quote can be agreed, paid or declined after the last counter-offer', async ({ page }) => {
  test.setTimeout(120000);
  const name = `Journey wedding ${Date.now()}`;
  const card = page.locator('.panel-box', { hasText: name });
  const as = async (email, path) => {
    await logout(page);
    await login(page, email);
    await page.goto(path);
  };
  const customer = () => as('aarav@utsavrent.in', '/quotes');
  const vendor = () => as('pinkcity@utsavrent.in', '/vendor/quotes');
  const offer = async (box, price, button) => {
    await card.getByPlaceholder(box).fill(price);
    await card.getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByText(/Quote sent|Counter-offer sent/)).toBeVisible();
  };

  await mockGeocode(page);
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/quotes');
  await page.getByPlaceholder(/College fest/).fill(name);
  await page.getByLabel('Date').fill(dayFrom(30));
  await page.getByPlaceholder(/Search an area/).fill('Malviya Nagar');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.locator('.address-result').first().click();
  await page.getByRole('button', { name: 'Broadcast requirement' }).click();
  await expect(page.getByText(/Requirement posted/)).toBeVisible();

  await vendor();
  await offer('Your price ₹', '50000', 'Send quote');
  await customer();
  await offer('Counter ₹', '40000', 'Counter');
  await vendor();
  await offer('Your price ₹', '46000', 'Counter');
  await customer();
  await offer('Counter ₹', '44000', 'Counter');
  await expect(card.getByText(/Waiting for the vendor/)).toBeVisible();
  await card.getByRole('button', { name: 'Decline' }).click();
  await page.getByRole('button', { name: 'Keep quote' }).click();
  await expect(card.getByText(/Waiting for the vendor/)).toBeVisible();

  await vendor();
  await expect(card.getByText(/All 3 counter-offers have been used/)).toBeVisible();
  await expect(card.getByPlaceholder('Your price ₹')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Decline' })).toBeVisible();
  await card.getByRole('button', { name: 'Agree to ₹44,000' }).click();
  await page.getByRole('button', { name: 'Agree to price' }).click();
  await expect(card.getByText(/Waiting for the customer to accept and pay/)).toBeVisible();

  await customer();
  await expect(card).toContainText('agreed to your price');
  await expect(card).toContainText('3/3 counter-offers used');
  await expect(card.getByPlaceholder('Counter ₹')).toHaveCount(0);
  await card.getByRole('button', { name: 'Accept and pay' }).click();
  await expect(page.getByText(/is confirmed with PinkCity/)).toBeVisible();
});

test('a vendor waiting for approval always reaches their approval page', async ({ page }) => {
  const failed = [];
  page.on('response', (r) => r.status() === 403 && failed.push(r.url()));
  await login(page, 'shreeram@utsavrent.in');
  await page.getByRole('link', { name: 'Vendor Desk' }).click();
  await expect(page).toHaveURL(/\/vendor\/onboarding$/);
  await page.goto('/vendor/orders');
  await expect(page).toHaveURL(/\/vendor\/onboarding$/);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('.banner-error')).toHaveCount(0);
  expect(failed).toEqual([]);
});

test('admins confirm before releasing a payout, and return to their page after logging in', async ({ page }) => {
  await page.goto('/admin/payouts');
  await expect(page).toHaveURL(/\/auth\?next=/);
  await page.getByLabel(/email/i).fill('admin@utsavrent.in');
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/payouts$/);

  const release = page.getByRole('button', { name: 'Release', exact: true });
  const waiting = await release.count();
  await release.first().click();
  await page.getByRole('button', { name: 'Go back' }).click();
  await page.reload();
  await expect(release).toHaveCount(waiting);
  await release.first().click();
  await page.getByRole('button', { name: 'Release payout' }).click();
  await expect(page.getByText('Payout released to the vendor.')).toBeVisible();
});
