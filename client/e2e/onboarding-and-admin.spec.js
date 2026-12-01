import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { login, logout, mockGeocode, pdf, photos } from './helpers';

test.describe.configure({ mode: 'serial' });
test.setTimeout(120000);

const stamp = Date.now();
const vendorEmail = `kavya${stamp}@example.com`;
const vendorPassword = 'Strong#Pass123';
const business = `Kavya Lights ${stamp}`;
const listingTitle = `LED fairy curtain ${stamp}`;

test('a business applies, gets its login from an admin, passes KYC and lists an item that goes live', async ({
  page,
}) => {
  await mockGeocode(page);
  await page.goto('/become-a-vendor');
  await page.getByLabel('Full name').fill('Kavya Joshi');
  await page.getByLabel('Mobile number').fill(`9${String(stamp).slice(-9)}`);
  await page.getByLabel('Email address').fill(vendorEmail);
  await page.getByLabel('Business name').fill(business);
  await page.getByLabel('Business address').fill('Malviya Nagar, Jaipur');
  await page.getByRole('button', { name: 'Sound & Light' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Send application' }).click();
  await expect(page.getByRole('heading', { name: 'Application received' })).toBeVisible();

  await login(page, 'admin@utsavrent.in');
  await page.goto('/admin/applications');
  const status = page.getByLabel('Application status');
  const application = page.locator('.application-card', { hasText: business });
  await application.getByRole('button', { name: 'Mark as contacted' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Spoke on the phone');
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as contacted' }).click();
  await expect(application).toHaveCount(0);
  await status.selectOption('contacted');
  await expect(application).toContainText('Spoke on the phone');
  await application.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create account' }).click();

  const details = page.getByRole('dialog', { name: 'Vendor login details' });
  await expect(details).toContainText(vendorEmail);
  const firstPassword = await details.locator('code').textContent();
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await details.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze();
  expect(violations).toEqual([]);
  await details.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(firstPassword)).toHaveCount(0);

  await status.selectOption('account_created');
  await application.getByRole('button', { name: 'Replace temporary password' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Replace password' }).click();
  const temporaryPassword = await details.locator('code').textContent();
  expect(temporaryPassword).not.toBe(firstPassword);

  await logout(page);
  await login(page, vendorEmail, temporaryPassword);
  await page.goto('/vendor');
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 720 });
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByLabel('Temporary password').fill(temporaryPassword);
  await page.getByLabel('New password', { exact: true }).fill(vendorPassword);
  await page.getByLabel('Repeat new password').fill(vendorPassword);
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toHaveCount(0);

  await page.goto('/');
  await expect(page).toHaveURL(/\/vendor\/onboarding/);
  await expect(page.getByLabel('Business name')).toHaveValue(business);
  await page.getByPlaceholder(/Search an area/).fill('Malviya Nagar Jaipur');
  await page.getByPlaceholder(/Search an area/).press('Enter');
  await page.locator('.address-result').first().click();
  await page.getByLabel('Shop address').fill('Malviya Nagar, Jaipur');
  await page.getByLabel('PAN').fill('ABCDE1234F');

  const uploaders = page.locator('.kyc-grid .uploader input[type=file]');
  await uploaders.nth(0).setInputFiles(pdf('aadhaar.pdf'));
  await uploaders.nth(1).setInputFiles(pdf('pan.pdf'));
  await uploaders.nth(2).setInputFiles(photos(1, 'shop'));
  await expect(page.locator('.kyc-grid .uploader-thumb')).toHaveCount(3);
  await page.getByLabel('UPI id').fill('kavya@okhdfc');
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Approval status:')).toBeVisible();
  await expect(page.getByText('pending')).toBeVisible();

  await logout(page);
  await login(page, 'admin@utsavrent.in');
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
  await login(page, vendorEmail, vendorPassword);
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
  await login(page, 'admin@utsavrent.in');
  await page.goto('/admin/listings');
  const pending = page.locator('.list-row', { hasText: listingTitle });
  await pending.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/Listing active/)).toBeVisible();

  await logout(page);
  await page.goto('/browse');
  await page.getByLabel('Search listings').fill(String(stamp));
  await page.getByRole('link', { name: listingTitle }).first().click();
  await expect(page.getByText('10+ units: ₹399/day')).toBeVisible();
});

test('admin dashboards load and every admin tab opens', async ({ page }) => {
  await login(page, 'admin@utsavrent.in');
  await expect(page.getByText('Platform revenue')).toBeVisible();
  for (const tab of [
    'Vendor applications',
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
    await page.getByRole('navigation', { name: 'Admin menu' }).getByRole('link', { name: tab }).click();
    await expect(page.getByRole('heading', { level: 1, name: tab })).toBeVisible();
    await expect(page.locator('.banner-error')).toHaveCount(0);
  }
  await expect(page).toHaveURL(/\/admin\/audit/);
});

test('roles are enforced in the browser', async ({ page }) => {
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/admin');
  await expect(page).not.toHaveURL(/\/admin/);
  await page.goto('/vendor');
  await expect(page).not.toHaveURL(/\/vendor$/);

  await logout(page);
  await page.goto('/bookings');
  await expect(page).toHaveURL(/\/auth/);
});
