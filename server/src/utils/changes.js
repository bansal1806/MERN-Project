export function applyChanges(doc, changes, prefix = '') {
  for (const [key, value] of Object.entries(changes)) doc.set(`${prefix}${key}`, value ?? undefined);
}
