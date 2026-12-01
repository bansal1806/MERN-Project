export const JAIPUR_CENTER = { lat: 26.9124, lng: 75.7873 };

export const VENDOR_TYPES = [
  { id: 'decor', label: 'Decor' },
  { id: 'tent', label: 'Tents & Seating' },
  { id: 'catering', label: 'Catering' },
  { id: 'accommodation', label: 'Accommodation' },
  { id: 'decorator', label: 'Decorator' },
  { id: 'sound_light', label: 'Sound & Light' },
  { id: 'event_team', label: 'Event Team' },
];

export const BOOKING_STEPS = [
  'awaiting_payment',
  'pending_vendor',
  'confirmed',
  'delivered',
  'in_use',
  'returned',
  'completed',
];

export const SERVICE_STEPS = ['awaiting_payment', 'confirmed', 'delivered', 'in_use', 'completed'];

export const DELIVERY_PROBLEMS = [
  { id: 'missing_item', label: 'Something is missing' },
  { id: 'quality', label: 'Quality problem' },
];

export const NO_SHOW = { id: 'no_show', label: 'Vendor did not show up' };
