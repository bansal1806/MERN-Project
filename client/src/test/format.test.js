import { describe, expect, it } from 'vitest';
import { FALLBACK_IMAGE, dateRange, imageOf, itemsTitle, rupees, statusLabel, toPaise } from '../utils/format';

describe('money helpers', () => {
  it('formats paise as whole rupees in the Indian style', () => {
    expect(rupees(12345600)).toBe('₹1,23,456');
    expect(rupees(0)).toBe('₹0');
  });

  it('treats missing amounts as zero', () => {
    expect(rupees(undefined)).toBe('₹0');
    expect(rupees(null)).toBe('₹0');
    expect(rupees('abc')).toBe('₹0');
  });

  it('converts rupees typed by the user into paise', () => {
    expect(toPaise('499')).toBe(49900);
    expect(toPaise(12.345)).toBe(1235);
    expect(toPaise('')).toBe(0);
    expect(toPaise('nope')).toBe(0);
  });
});

describe('display helpers', () => {
  it('picks the first listing image or falls back', () => {
    expect(imageOf({ images: [{ url: 'https://a/1.jpg' }] })).toBe('https://a/1.jpg');
    expect(imageOf({ images: ['https://a/2.jpg'] })).toBe('https://a/2.jpg');
    expect(imageOf({ image: 'https://a/3.jpg' })).toBe('https://a/3.jpg');
    expect(imageOf({})).toBe(FALLBACK_IMAGE);
  });

  it('builds a booking title from its items', () => {
    const booking = {
      items: [
        { titleSnapshot: 'Chiavari chair', qty: 50 },
        { titleSnapshot: 'Stage', qty: 1 },
      ],
    };
    expect(itemsTitle(booking)).toBe('Chiavari chair x50, Stage');
    expect(itemsTitle({ items: [] })).toBe('Booking');
  });

  it('shows one date when start and end are the same day', () => {
    expect(dateRange('2026-12-05', '2026-12-05')).toBe('5 Dec 2026');
    expect(dateRange('2026-12-05', '2026-12-07')).toBe('5 Dec 2026 to 7 Dec 2026');
  });

  it('turns status codes into words', () => {
    expect(statusLabel('pending_vendor')).toBe('pending vendor');
    expect(statusLabel(undefined)).toBe('');
  });
});
