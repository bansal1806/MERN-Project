export function valueOrRemove(value, saved) {
  if (value) return value;
  return saved ? null : undefined;
}
