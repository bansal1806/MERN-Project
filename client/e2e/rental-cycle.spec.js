import { test, expect } from '@playwright/test';
import { login, logout, photos } from './helpers';

const LISTING = 'Traditional Marigold & Rose Backdrop Set';

test.describe.configure({ mode: 'serial' });

test('customer searches, books and pays, then the vendor delivers and the deposit comes back', async ({ page }) => {
  await login(page, 'aarav@utsavrent.in');

  await page.getByLabel('Search listings').fill('marigold');
  await expect(page.getByRole('heading', { name: LISTING })).toBeVisible();
  await page.getByRole('link', { name: LISTING }).first().click();

  await expect(page.getByRole('heading', { name: LISTING, level: 1 })).toBeVisible();
  await expect(page.getByText(/available from/)).toBeVisible();
  await page.getByRole('button', { name: /add to cart & proceed/i }).click();

  await expect(page).toHaveURL(/\/cart/);
  await expect(page.getByText('Total payable')).toBeVisible();
  await expect(page.getByText('Refundable deposit')).toBeVisible();
  const pay = page.getByRole('button', { name: /pay with razorpay/i });
  await expect(pay).toBeEnabled();
  await pay.click();

  await expect(page).toHaveURL(/\/bookings/);
  await expect(page.getByText(/Payment received/)).toBeVisible();
  const card = page.locator('.panel-box', { hasText: LISTING }).filter({ hasText: 'pending vendor' }).first();
  await expect(card).toBeVisible();
  const bookingNo = (await card.locator('.booking-no').textContent()).trim();

  await logout(page);
  await login(page, 'royal@utsavrent.in');
  await expect(page.getByText('New booking requests')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(bookingNo) }).click();
  await expect(page).toHaveURL(/\/vendor\/bookings\//);

  const order = page.locator('.panel-box.focused');
  await expect(order).toContainText(bookingNo);
  await order.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('Booking accepted.')).toBeVisible();

  await order.locator('.uploader input[type=file]').setInputFiles(photos(3, 'delivery'));
  await expect(order.locator('.uploader-thumb')).toHaveCount(3);
  await order.getByRole('button', { name: 'Mark delivered' }).click();
  await expect(page.getByText('Marked as delivered.')).toBeVisible();

  await logout(page);
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/bookings');
  const mine = page.locator('.panel-box', { hasText: bookingNo });
  await expect(mine.getByAltText('Delivery photos')).toHaveCount(3);
  await mine.getByRole('button', { name: /confirm good delivery/i }).click();
  await expect(page.getByText('Thanks! Delivery confirmed.')).toBeVisible();

  await logout(page);
  await login(page, 'royal@utsavrent.in');
  await page.goto('/vendor/orders');
  const returning = page.locator('.panel-box', { hasText: bookingNo });
  await returning.locator('.uploader input[type=file]').setInputFiles(photos(3, 'return'));
  await expect(returning.locator('.uploader-thumb')).toHaveCount(3);
  await returning.getByRole('button', { name: /record return/i }).click();
  await expect(page.getByText('Return recorded.')).toBeVisible();

  await logout(page);
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/bookings');
  const done = page.locator('.panel-box', { hasText: bookingNo });
  await expect(done.getByText(/Returned in good condition/)).toBeVisible();
  await expect(done.getByRole('img', { name: 'Return photos' })).toHaveCount(3);
});

test('a damage claim can be disputed with photos and resolved by an admin', async ({ page }) => {
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/browse');
  await page.getByLabel('Search listings').fill('fairy');
  await page
    .getByRole('link', { name: /Warm String Fairy Lights/ })
    .first()
    .click();
  await page.getByRole('button', { name: /add to cart & proceed/i }).click();
  await page.getByRole('button', { name: /pay with razorpay/i }).click();
  await expect(page.getByText(/Payment received/)).toBeVisible();
  const card = page
    .locator('.panel-box', { hasText: 'Warm String Fairy Lights' })
    .filter({ hasText: 'pending vendor' })
    .first();
  const bookingNo = (await card.locator('.booking-no').textContent()).trim();

  const vendorEmail = 'pinkcity@utsavrent.in';
  await logout(page);
  await login(page, vendorEmail);
  await page.goto('/vendor/orders');
  const order = page.locator('.panel-box', { hasText: bookingNo });
  await order.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('Booking accepted.')).toBeVisible();
  await order.locator('.uploader input[type=file]').setInputFiles(photos(3, 'delivery'));
  await expect(order.locator('.uploader-thumb')).toHaveCount(3);
  await order.getByRole('button', { name: 'Mark delivered' }).click();
  await expect(page.getByText('Marked as delivered.')).toBeVisible();

  await logout(page);
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/bookings');
  await page
    .locator('.panel-box', { hasText: bookingNo })
    .getByRole('button', { name: /confirm good delivery/i })
    .click();
  await expect(page.getByText('Thanks! Delivery confirmed.')).toBeVisible();

  await logout(page);
  await login(page, vendorEmail);
  await page.goto('/vendor/orders');
  const returning = page.locator('.panel-box', { hasText: bookingNo });
  await returning.locator('.uploader input[type=file]').setInputFiles(photos(3, 'return'));
  await expect(returning.locator('.uploader-thumb')).toHaveCount(3);
  await returning.getByLabel('Condition').selectOption('damaged');
  await returning.getByPlaceholder('Claim ₹').fill('500');
  await returning.getByRole('button', { name: /record return/i }).click();
  await expect(page.getByText('Return recorded.')).toBeVisible();

  await logout(page);
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/bookings');
  const claimed = page.locator('.panel-box', { hasText: bookingNo });
  await expect(claimed.getByText(/claims/)).toBeVisible();
  await claimed.getByRole('button', { name: 'Dispute claim' }).click();
  const modal = page.locator('.modal-card');
  await modal.getByRole('textbox').fill('The bulbs were already broken at delivery.');
  await modal.locator('input[type=file]').setInputFiles(photos(1, 'evidence'));
  await expect(modal.locator('.uploader-thumb')).toHaveCount(1);
  await modal.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText(/Claim disputed/)).toBeVisible();

  await page.locator('.panel-box', { hasText: bookingNo }).getByRole('button', { name: 'View dispute' }).click();
  await expect(page.locator('.dispute-card')).toContainText('The bulbs were already broken');

  await logout(page);
  await login(page, 'admin@utsavrent.in');
  await page.goto('/admin/disputes');
  const dispute = page.locator('.panel-box', { hasText: bookingNo });
  await expect(dispute).toBeVisible();
  await expect(dispute).toContainText('The bulbs were already broken at delivery.');
  await expect(dispute.getByRole('img', { name: 'Dispute evidence' }).last()).toBeVisible();
  await dispute.getByRole('button', { name: /View evidence and messages/ }).click();
  const panel = page.locator('.dispute-card');
  await expect(panel.locator('.dispute-thread')).toContainText('The bulbs were already broken');
  const evidence = panel.locator('.dispute-thread a').first();
  await expect(evidence.getByRole('img')).toBeVisible();
  expect((await page.request.get(await evidence.getAttribute('href'))).status()).toBe(200);
  await panel.getByRole('button', { name: 'Close' }).click();

  await dispute.getByRole('spinbutton').fill('200');
  await dispute.getByRole('button', { name: 'Split deposit' }).click();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(dispute.getByRole('button', { name: 'Split deposit' })).toBeEnabled();
  await dispute.getByRole('button', { name: 'Split deposit' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Some bulbs were damaged.');
  await page.getByRole('dialog').getByRole('button', { name: 'Split deposit' }).click();
  await expect(page.getByText('Dispute resolved and deposit split.')).toBeVisible();

  await page.goto('/admin');
  const gmv = page.locator('.stat-card', { hasText: 'GMV' });
  await expect(gmv).toBeVisible();
  await expect(gmv.locator('strong')).not.toHaveText('₹0');
  await expect(page.getByText('No paid bookings in this period.')).toHaveCount(0);

  await logout(page);
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/bookings');
  const settled = page.locator('.panel-box', { hasText: bookingNo });
  await expect(settled.getByText(/Deposit refunded/)).toBeVisible();
  await settled.getByRole('button', { name: /write review/i }).click();
  await page.getByPlaceholder(/Punctuality/).fill('Fair resolution, lights were bright.');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Thanks for your review!')).toBeVisible();
  await page.reload();
  await expect(
    page.locator('.panel-box', { hasText: bookingNo }).getByRole('button', { name: /write review/i }),
  ).toHaveCount(0);
});
