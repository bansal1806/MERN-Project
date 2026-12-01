export function homeFor(user) {
  if (user.role === 'admin') return '/admin';
  if (user.role === 'vendor') return user.vendorStatus === 'approved' ? '/vendor' : '/vendor/onboarding';
  return '/browse';
}

export function afterLogin(user, next) {
  const staysOnSite = /^\/(?![/\\])/.test(next ?? '');
  return user.role === 'customer' && staysOnSite ? next : homeFor(user);
}
