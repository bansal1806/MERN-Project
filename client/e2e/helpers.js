import { expect } from '@playwright/test';

export const PASSWORD = 'utsav123';

export async function login(page, email, role, password = PASSWORD) {
  await page.goto(`/auth?role=${role}`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: new RegExp(`login as ${role}`, 'i') }).click();
  await expect(page).not.toHaveURL(/\/auth/);
}

export async function logout(page) {
  await page.context().clearCookies();
  await page.goto('/');
}

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export function photos(count, prefix = 'photo') {
  return Array.from({ length: count }, (_, i) => ({
    name: `${prefix}-${i + 1}.png`,
    mimeType: 'image/png',
    buffer: Buffer.concat([PNG_1PX, Buffer.from(`${prefix}-${i}-${Date.now()}-${Math.random()}`)]),
  }));
}

export function pdf(name) {
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n${name}-${Date.now()}\n%%EOF`) };
}
