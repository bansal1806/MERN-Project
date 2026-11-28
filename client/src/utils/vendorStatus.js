export function needsApplication(vendor) {
  if (!vendor) return true;
  if (vendor.status === 'rejected') return true;
  return vendor.status === 'pending' && !(vendor.kycDocs?.length > 0 && vendor.location);
}
