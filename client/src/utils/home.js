export function homeFor(user) {
  if (user.role === 'admin') return '/admin';
  if (user.role === 'vendor') return user.vendorStatus === 'approved' ? '/vendor' : '/vendor/onboarding';
  return '/browse';
}

const ALLOWED_AREAS = {
  admin: /^\/(admin|profile)(?=[/?]|$)/,
  vendor: /^\/(vendor|profile)(?=[/?]|$)/,
  customer: /^\/(?![/\\]|(admin|vendor)(?=[/?]|$))/,
};

export function afterLogin(user, next) {
  const home = homeFor(user);
  if (user.role === 'vendor' && home !== '/vendor') return home;
  return ALLOWED_AREAS[user.role]?.test(next ?? '') ? next : home;
}
