import { test, expect } from '@playwright/test';
import { login, logout, photos, PASSWORD } from './helpers';

const API = 'http://localhost:5055/api/v1';

async function read(page, path) {
  const response = await page.request.get(`${API}${path}`);
  return response.json();
}

test('customers can remove their photo, phone number and billing details', async ({ page }) => {
  const email = `clear${Date.now()}@example.com`;
  await page.goto('/auth?mode=register');
  await page.getByLabel('Full name').fill('Clear Test');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/Mobile/).fill(`8${String(Date.now()).slice(-9)}`);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/browse/);

  const me = async () => (await read(page, '/users/me')).data;
  const photo = page.locator('.uploader').first();
  const saveProfile = page.getByRole('button', { name: 'Save profile' });
  await page.goto('/profile');
  await photo.locator('input[type=file]').setInputFiles(photos(1, 'me'));
  await expect(photo.locator('.uploader-thumb')).toHaveCount(1);
  await saveProfile.click();
  await expect.poll(async () => Boolean((await me()).avatarUrl)).toBe(true);
  expect((await me()).phone).toBeTruthy();

  await page.reload();
  await photo.getByRole('button', { name: 'Remove' }).click();
  await page.getByLabel('Mobile').fill('');
  await saveProfile.click();
  await expect.poll(async () => Boolean((await me()).avatarUrl)).toBe(false);
  expect((await me()).phone).toBeUndefined();
  await page.reload();
  await expect(page.getByLabel('Mobile')).toHaveValue('');
  await expect(photo.locator('.uploader-thumb')).toHaveCount(0);

  await page.getByLabel('Organisation name').fill('Clear College');
  await page.getByLabel('Billing address').fill('Old road');
  await page.getByRole('button', { name: 'Create organisation' }).click();
  await page.getByRole('button', { name: 'Update organisation' }).waitFor();
  await page.getByLabel('Billing address').fill('');
  await page.getByRole('button', { name: 'Update organisation' }).click();
  await expect
    .poll(async () => (await read(page, '/organisations/me')).data.billingAddress ?? 'removed')
    .toBe('removed');
});

test('vendors can remove their logo, but must keep a phone number and a way to be paid', async ({ page }) => {
  await login(page, 'royal@utsavrent.in');
  const vendor = async () => (await read(page, '/vendors/me')).data;
  const before = await vendor();
  const save = page.getByRole('button', { name: 'Save shop profile' });
  const logo = page.locator('.uploader').first();

  await page.goto('/vendor/profile');
  await logo.locator('input[type=file]').setInputFiles(photos(1, 'logo'));
  await expect(logo.locator('.uploader-thumb')).toHaveCount(1);
  await page.getByLabel('UPI id for payouts').fill('royal@okhdfc');
  await save.click();
  await expect.poll(async () => Boolean((await vendor()).logoUrl)).toBe(true);

  await page.reload();
  await logo.getByRole('button', { name: 'Remove' }).click();
  await save.click();
  await expect.poll(async () => Boolean((await vendor()).logoUrl)).toBe(false);

  await page.reload();
  await page.getByLabel('UPI id for payouts').fill('');
  await page.getByLabel('Bank account').fill('');
  await save.click();
  const error = page.getByText(/Keep a UPI ID or bank account/);
  await expect(error).toBeInViewport();
  expect((await vendor()).payout.upiId).toBe('royal@okhdfc');
  if (before.payout?.upiId) {
    await page.getByLabel('UPI id for payouts').fill(before.payout.upiId);
    await page.getByLabel('Bank account').fill(before.payout.bankLast4 ?? '');
    await save.click();
    await expect.poll(async () => (await vendor()).payout.upiId).toBe(before.payout.upiId);
  }

  await page.goto('/profile');
  await page.getByLabel('Mobile').fill('');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText(/Vendors need a mobile number/)).toBeInViewport();
});

test('clicking a notification marks only that one as read', async ({ page }) => {
  await login(page, 'aarav@utsavrent.in');
  await page.request.post(`${API}/requirements`, {
    data: {
      eventType: 'Notification test',
      eventDate: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
      location: { lng: 75.8243, lat: 26.8549 },
      address: 'Malviya Nagar, Jaipur',
    },
  });
  await logout(page);
  await login(page, 'pinkcity@utsavrent.in');
  const unread = async () => (await read(page, '/notifications?limit=15')).meta.unreadCount;
  const before = await unread();
  expect(before).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Notifications' }).click();
  await page.locator('.bell-item.unread', { hasText: 'Notification test' }).first().click();
  await expect(page).toHaveURL(/\/vendor\/requirements\//);
  await expect(page.locator('.panel-box.focused')).toContainText('Notification test');
  await expect.poll(unread).toBe(before - 1);
  await page.reload();
  const badge = page.locator('.bell-wrapper .cart-badge');
  if (before > 1) await expect(badge).toHaveText(String(before - 1));
  else await expect(badge).toHaveCount(0);
});
