export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function toDay(value) {
  const d = new Date(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function addDays(value, n) {
  return new Date(toDay(value).getTime() + n * DAY);
}

export function endOfDay(value) {
  return new Date(addDays(value, 1).getTime() - 1);
}

export function daysBetweenInclusive(start, end) {
  return Math.round((toDay(end) - toDay(start)) / DAY) + 1;
}

export function eachDay(start, end) {
  const days = [];
  for (let t = toDay(start).getTime(); t <= toDay(end).getTime(); t += DAY) days.push(new Date(t));
  return days;
}

export function isoDay(value) {
  return toDay(value).toISOString().slice(0, 10);
}
