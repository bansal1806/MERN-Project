import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { login } from './helpers';

const DASHBOARDS = [
  { name: 'Admin', email: 'admin@utsavrent.in', quick: 'Bookings', more: 'Audit log', path: /\/admin\/audit$/ },
  { name: 'Vendor', email: 'royal@utsavrent.in', quick: 'Orders', more: 'Earnings', path: /\/vendor\/earnings$/ },
];

for (const { name, email, quick, more, path } of DASHBOARDS) {
  test(`${name} menus work on phones and computers`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 375, height: 700 });
    await login(page, email, name.toLowerCase());

    const bar = page.getByRole('navigation', { name: `${name} quick menu` });
    await expect(page.getByRole('navigation', { name: `${name} menu`, exact: true })).toBeHidden();
    await bar.getByRole('link', { name: quick }).click();
    await expect(page.getByRole('heading', { level: 1, name: quick })).toBeVisible();
    await expect(bar.getByRole('link', { name: quick })).toHaveAttribute('aria-current', 'page');

    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const contentBottom = await page
      .locator('.dashboard > section')
      .evaluate((section) => section.getBoundingClientRect().bottom);
    expect(contentBottom).toBeLessThanOrEqual((await bar.boundingBox()).y);

    const moreButton = bar.getByRole('button', { name: 'More' });
    await moreButton.click();
    const menu = page.getByRole('dialog', { name: `${name} menu` });
    await expect(menu).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .include('dialog')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(violations).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(moreButton).toBeFocused();

    await moreButton.click();
    await menu.getByRole('link', { name: more }).click();
    await expect(page).toHaveURL(path);
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: more })).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(bar).toBeHidden();
    const sidebar = page.getByRole('navigation', { name: `${name} menu`, exact: true });
    await expect(sidebar.getByRole('link', { name: more })).toHaveAttribute('aria-current', 'page');

    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto(new URL(page.url()).pathname);
    const current = sidebar.getByRole('link', { name: more });
    await expect(current).toBeInViewport({ ratio: 1 });
  });
}
