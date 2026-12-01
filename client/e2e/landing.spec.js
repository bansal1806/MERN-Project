import { test, expect } from '@playwright/test';
import { login, mockGeocode } from './helpers';

const HEADLINE = 'Your celebration, beautifully set.';

test('visitors see the courtyard being decorated as they scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();

  const scene = page.locator('.scene');
  await expect(scene).toHaveAttribute('data-step', '1');
  for (const step of [2, 3, 4]) {
    await page.locator('.scene-track').evaluate((track, target) => {
      const stage = track.firstElementChild;
      const start = track.getBoundingClientRect().top + window.scrollY - 64;
      window.scrollTo(0, start + (track.offsetHeight - stage.offsetHeight) * ((target - 0.5) / 4));
    }, step);
    await expect(scene).toHaveAttribute('data-step', String(step));
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(scene).toHaveAttribute('data-step', '4');

  const closing = page.locator('.closing');
  const lanternOpacity = () =>
    page
      .locator('.evening-lantern')
      .first()
      .evaluate((lantern) => getComputedStyle(lantern).opacity);
  await expect(closing).not.toHaveClass(/seen/);
  expect(await lanternOpacity()).toBe('0');
  await page.getByRole('heading', { name: 'What are you celebrating?' }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 400);
  await expect(closing).toHaveClass(/seen/);
  await expect.poll(lanternOpacity).toBe('1');
  const running = () =>
    closing.evaluate(
      (section) => section.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
    );
  await expect.poll(running, { timeout: 6000 }).toBe(0);
});

test('the brand name and login button fit on small phones', async ({ page }) => {
  for (const width of [320, 360, 375]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    const name = page.locator('.brand-name');
    const loginButton = page.getByRole('banner').getByRole('link', { name: 'Login', exact: true });
    await expect(name).toHaveText('Utsav Rent');
    await expect(name).toBeInViewport({ ratio: 1 });
    await expect(page.getByTitle('View Cart')).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.evaluate(() => document.fonts.check('24px "Yatra One"'))).toBe(true);
    const nameBox = await name.boundingBox();
    expect(nameBox.x + nameBox.width).toBeLessThan((await loginButton.boundingBox()).x);
  }
});

test('people who prefer less motion see the finished courtyard straight away', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.scene')).toHaveAttribute('data-step', '4');
  const { track, stage } = await page.locator('.scene-track').evaluate((element) => ({
    track: element.offsetHeight,
    stage: element.firstElementChild.offsetHeight,
  }));
  expect(track).toBe(stage);
  const opacities = await page
    .locator('.evening-lantern, .evening-window, .evening-bulb')
    .evaluateAll((items) => items.map((item) => getComputedStyle(item).opacity));
  expect(new Set(opacities)).toEqual(new Set(['1']));
});

test('visitors can search, open a category and open the vendor application', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockGeocode(page);
  await page.goto('/');
  const date = await page.getByLabel('Event date').getAttribute('min');
  await page.getByLabel('What do you need?').fill('marigold');
  await page.getByLabel('Venue').fill('Malviya Nagar');
  await page.getByLabel('Event date').fill(date);
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page).toHaveURL(/\/browse\?/);
  await expect(page.getByLabel('Search listings')).toHaveValue('marigold');
  await expect(page.getByLabel('Event start date')).toHaveValue(date);
  await expect(page.getByLabel('Event end date')).toHaveValue(date);
  await expect(page.getByText('Within 25 km of Malviya Nagar, Jaipur')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Marigold/ })).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: 'Lighting and sound' }).click();
  await expect(page.locator('.category-card.active')).toContainText('Lighting & Sound');
  await expect(page.locator('.product-card')).toHaveCount(3);

  await page.goto('/');
  await page.getByRole('link', { name: 'List your items' }).click();
  await expect(page).toHaveURL(/\/become-a-vendor$/);
  await expect(page.getByRole('button', { name: 'Send application' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'terms' })).toHaveAttribute('href', '/terms');
  await expect(page.getByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/privacy');
});

test('the page appears even when the server does not answer', async ({ page }) => {
  await page.route('**/api/v1/**', () => {});
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse decor' })).toBeVisible();
});

test('signed-in people skip the marketing page and return to it after logging out', async ({ page }) => {
  const people = [
    ['aarav@utsavrent.in', 'customer', /\/browse$/],
    ['royal@utsavrent.in', 'vendor', /\/vendor$/],
    ['admin@utsavrent.in', 'admin', /\/admin$/],
  ];
  for (const [email, role, home] of people) {
    await login(page, email);
    await expect(page).toHaveURL(home);
    await page.goto('/');
    await expect(page).toHaveURL(home);
    if (role === 'customer') await page.goto('/bookings');
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  }
});

test('reloading after the short login expires keeps people signed in', async ({ page, context }) => {
  await login(page, 'aarav@utsavrent.in');
  await page.goto('/bookings');
  await expect(page.getByRole('heading', { name: /My Bookings/ })).toBeVisible();

  await context.clearCookies({ name: 'accessToken' });
  await page.reload();
  await expect(page.getByRole('heading', { name: /My Bookings/ })).toBeVisible();
  await expect(page).toHaveURL(/\/bookings$/);
});
