import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { login } from './helpers';

const WIDTHS = [320, 375, 768, 861, 1280];
const MAIN_BUTTONS = '.btn-primary, .btn-dark, .btn-outline, .btn-danger, .btn-danger-soft';

const VISITS = [
  {
    name: 'visitor',
    pages: ['/', '/browse', '/auth', '/auth?mode=register', '/become-a-vendor', '/terms', '/privacy'],
  },
  {
    name: 'customer',
    email: 'aarav@utsavrent.in',
    pages: ['/browse', '/cart', '/bookings', '/quotes', '/profile'],
  },
  {
    name: 'vendor',
    email: 'royal@utsavrent.in',
    pages: ['/vendor', '/vendor/orders', '/vendor/listings', '/vendor/calendar', '/vendor/profile'],
  },
  {
    name: 'admin',
    email: 'admin@utsavrent.in',
    pages: ['/admin', '/admin/applications', '/admin/vendors', '/admin/bookings', '/admin/disputes', '/admin/settings'],
  },
];

function headerProblems(header) {
  const items = [...header.querySelectorAll('.brand-group, .nav-links, .header-actions > *')]
    .map((item) => ({ name: item.className || item.tagName, box: item.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0);
  const cutOff = items.filter(({ box }) => box.left < 0 || box.right > window.innerWidth + 1);
  const overlaps = items.filter(({ box: a }, i) =>
    items
      .slice(i + 1)
      .some(
        ({ box: b }) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
      ),
  );
  return [...cutOff.map(({ name }) => `${name} is cut off`), ...overlaps.map(({ name }) => `${name} overlaps`)];
}

for (const visit of VISITS) {
  test(`${visit.name} pages fit every screen size and are accessible`, async ({ page }) => {
    test.setTimeout(180000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (visit.email) await login(page, visit.email);

    if (visit.name === 'customer') {
      await page.goto('/browse');
      await page.getByRole('button', { name: 'Add to Cart' }).first().click();
    }

    const problems = [];
    for (const path of visit.pages) {
      await page.goto(path);
      await expect(page.locator('main')).not.toBeEmpty();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(150);
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (extra > 0) problems.push(`${path} at ${width}px scrolls sideways by ${extra}px`);

        const header = await page.locator('.app-header').evaluate(headerProblems);
        problems.push(...header.map((problem) => `${path} header at ${width}px: ${problem}`));

        if (width === 375) {
          const short = await page
            .locator(MAIN_BUTTONS)
            .evaluateAll((buttons) =>
              buttons
                .filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < 43.5)
                .map((b) => b.textContent.trim()),
            );
          if (short.length) problems.push(`${path} has short buttons on phones: ${[...new Set(short)].join(', ')}`);
        }

        if (width === 375 || width === 1280) {
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
            .exclude('.leaflet-container')
            .analyze();
          for (const v of violations) {
            const where = v.nodes
              .slice(0, 4)
              .map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? n.failureSummary})`);
            problems.push(`${path} at ${width}px ${v.id} x${v.nodes.length}: ${where.join(' | ')}`);
          }
        }
      }
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}

test('admin chart details are readable and never widen the page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, 'admin@utsavrent.in');
  await page.setViewportSize({ width: 1280, height: 800 });
  const chart = page.locator('.recharts-wrapper').first();
  const details = chart.locator('.recharts-tooltip-wrapper');
  await expect(chart).toBeVisible();
  await expect(async () => {
    await page.mouse.move(2, 2);
    await chart.hover();
    await expect(details).toBeVisible({ timeout: 1000 });
  }).toPass();

  const { violations } = await new AxeBuilder({ page }).include('.chart-box').withRules(['color-contrast']).analyze();
  expect.soft(violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))).toEqual([]);
  await expect.soft(details).toContainText('₹');

  await page.setViewportSize({ width: 375, height: 800 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);
});
