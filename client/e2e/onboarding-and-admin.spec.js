import { test, expect } from '@playwright/test';
import { login, logout, pdf, photos } from './helpers';

test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const vendorEmail = `kavya${stamp}@example.com`;
const vendorPassword = 'Strong#Pass123';
const business = `Kavya Lights ${stamp}`;
const listingTitle = `LED fairy curtain ${stamp}`;

test('a new vendor registers, applies with KYC, gets approved and lists an item that goes live', async ({ page }) => {
  await page.goto('/auth?role=vendor');
  await page
    .getByRole('button', { name: /sign up|create|register/i })
    .last()
    .click();
  await page.getByLabel(/full name/i).fill('Kavya Joshi');
  await page.getByLabel(/business/i).fill(business);
  await page.getByLabel(/email/i).fill(vendorEmail);
  await page.getByLabel(/password/i).fill(vendorPassword);
  const register = page.getByRole('button', { name: /register as vendor/i });
  await page.getByRole('checkbox').check();
  await register.click();
  await expect(page).toHaveURL(/\/vendor\/onboarding/);

  await page.getByLabel('Business name').fill(business);
  await page.getByRole('button', { name: 'Sound & Light' }).click();
  await page.getByPlaceholder(/Search an area/).fill('Malviya Nagar Jaipur');
  await page.getByPlaceholder(/Search an area/).press('Enter');
  const geocoded = await page
    .locator('.address-result')
    .first()
    .waitFor({ timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!geocoded, 'The map search service did not answer, so the shop location cannot be set');
  await page.locator('.address-result').first().click();
  await page.getByLabel('Shop address').fill('Malviya Nagar, Jaipur');
  await page.getByLabel('PAN').fill('ABCDE1234F');

  const uploaders = page.locator('.kyc-grid .uploader input[type=file]');
  await uploaders.nth(0).setInputFiles(pdf('aadhaar.pdf'));
  await uploaders.nth(1).setInputFiles(pdf('pan.pdf'));
  await uploaders.nth(2).setInputFiles(photos(1, 'shop'));
  await expect(page.locator('.kyc-grid .uploader-thumb')).toHaveCount(3);
  await page.getByLabel('UPI id').fill('kavya@okhdfc');
  await page.getByRole('button', { name: 'Submit application' }).click();
  await expect(page.getByText('Application status:')).toBeVisible();
  await expect(page.getByText('pending')).toBeVisible();

  await logout(page);
  await login(page, 'admin@utsavrent.in', 'admin');
  await page.goto('/admin/vendors');
  const card = page.locator('.panel-box', { hasText: business });
  await card.getByRole('button', { name: 'Review KYC' }).click();
  const approve = card.getByRole('button', { name: 'Approve vendor' });
  await expect(approve).toBeDisabled();
  const docs = card.locator('.kyc-viewer .list-row');
  await expect(docs).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const row = docs.nth(i);
    await row.getByRole('button', { name: 'Valid', exact: true }).click();
    await expect(row.getByText('verified', { exact: true })).toBeVisible();
  }
  await expect(approve).toBeEnabled();
  await approve.click();
  await expect(page.getByText(`${business}: vendor approved.`)).toBeVisible();
  await expect(page.locator('.panel-box', { hasText: business })).toHaveCount(0);

  await logout(page);
  await login(page, vendorEmail, 'vendor', vendorPassword);
  await page.goto('/vendor/listings');
  const editor = page.locator('.listing-editor');
  await editor.getByLabel('Category').selectOption({ index: 1 });
  await editor.getByLabel('Title').fill(listingTitle);
  await editor.getByLabel('Units in stock').fill('20');
  await editor.getByLabel('Price per day (₹)').fill('499');
  await editor.getByLabel('Deposit per unit (₹)').fill('1000');
  await editor.getByRole('button', { name: /add bulk price/i }).click();
  await editor.getByLabel('Minimum quantity').fill('10');
  await editor.getByLabel('Bulk price per day').fill('399');
  await editor.locator('.uploader input[type=file]').setInputFiles(photos(2, 'listing'));
  await expect(editor.locator('.uploader-thumb')).toHaveCount(2);
  await editor.getByRole('button', { name: /submit for review/i }).click();
  await expect(page.getByText(`${listingTitle} sent for review.`)).toBeVisible();

  const row = page.locator('.list-row', { hasText: listingTitle });
  await row.getByRole('button', { name: 'Edit' }).click();
  await page.locator('.listing-editor').getByLabel('Price per day (₹)').fill('549');
  await page.locator('.listing-editor').getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(`${listingTitle} saved.`)).toBeVisible();
  await expect(row).toContainText('₹549/day');

  await logout(page);
  await login(page, 'admin@utsavrent.in', 'admin');
  await page.goto('/admin/listings');
  const pending = page.locator('.list-row', { hasText: listingTitle });
  await pending.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/Listing active/)).toBeVisible();

  await logout(page);
  await page.goto('/');
  await page.getByLabel('Search listings').fill(String(stamp));
  await page.getByRole('link', { name: listingTitle }).first().click();
  await expect(page.getByText('10+ units: ₹399/day')).toBeVisible();
});

test('admin dashboards load and every admin tab opens', async ({ page }) => {
  await login(page, 'admin@utsavrent.in', 'admin');
  await expect(page.getByText('Platform revenue')).toBeVisible();
  for (const tab of [
    'Vendor KYC',
    'Listings',
    'Disputes',
    'Bookings',
    'Payouts',
    'Payments',
    'Categories',
    'Coupons',
    'Users',
    'Settings',
    'Audit log',
  ]) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.locator('.banner-error')).toHaveCount(0);
  }
  await expect(page).toHaveURL(/\/admin\/audit/);
});

test('roles are enforced in the browser', async ({ page }) => {
  await login(page, 'aarav@utsavrent.in', 'customer');
  await page.goto('/admin');
  await expect(page).not.toHaveURL(/\/admin/);
  await page.goto('/vendor');
  await expect(page).not.toHaveURL(/\/vendor$/);

  await logout(page);
  await page.goto('/bookings');
  await expect(page).toHaveURL(/\/auth/);
});
