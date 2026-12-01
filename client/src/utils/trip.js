import { daysFromToday } from './format';

export const MAX_TRIP_DAYS = 60;
const DAY_MS = 86400000;

const toTime = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '') ? Date.parse(`${iso}T00:00:00Z`) : NaN);

export function defaultTrip() {
  return { startDate: daysFromToday(7), days: 2 };
}

export function isValidTrip(trip) {
  return (
    !Number.isNaN(toTime(trip?.startDate)) &&
    trip.startDate >= daysFromToday(0) &&
    Number.isInteger(trip.days) &&
    trip.days >= 1 &&
    trip.days <= MAX_TRIP_DAYS
  );
}

export function lastDay({ startDate, days }) {
  const time = toTime(startDate);
  return Number.isNaN(time) ? '' : new Date(time + (Math.max(1, days) - 1) * DAY_MS).toISOString().slice(0, 10);
}

export function tripFromRange({ startDate, endDate }) {
  const trip = { startDate, days: (toTime(endDate) - toTime(startDate)) / DAY_MS + 1 };
  return isValidTrip(trip) ? trip : null;
}
