import { Setting } from '../models/index.js';
import { DEFAULT_SETTINGS, EDITABLE_SETTINGS, settings } from '../config/settings.js';

function pickEditable(source) {
  return Object.fromEntries(EDITABLE_SETTINGS.filter((k) => source?.[k] !== undefined).map((k) => [k, source[k]]));
}

export async function refreshSettings() {
  const doc = await Setting.findById('platform').lean();
  Object.assign(settings, DEFAULT_SETTINGS, pickEditable(doc?.values));
  return currentSettings();
}

export function currentSettings() {
  return pickEditable(settings);
}

export async function updateSettings(admin, values) {
  const doc = await Setting.findById('platform');
  const merged = { ...(doc?.values ?? {}), ...pickEditable(values) };
  await Setting.findByIdAndUpdate(
    'platform',
    { values: merged, updatedBy: admin._id },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  return refreshSettings();
}

export async function resetSettings(admin) {
  await Setting.findByIdAndUpdate('platform', { values: {}, updatedBy: admin._id }, { upsert: true });
  return refreshSettings();
}
