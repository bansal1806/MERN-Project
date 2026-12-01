import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Star, MapPin, ShieldCheck } from 'lucide-react';
import { api, apiList } from '../services/api';
import { useResource } from '../hooks/useResource';
import { imageOf, rupees, shortDate, statusLabel } from '../utils/format';
import { Empty, ErrorBanner } from '../components/Feedback';
import { ListingGridSkeleton } from '../components/ui/Skeleton';

export default function VendorPublicPage() {
  const { id } = useParams();
  const loadVendor = useCallback(() => api.get(`/vendors/${id}`), [id]);
  const profile = useResource(loadVendor);
  const loadReviews = useCallback(() => apiList(`/vendors/${id}/reviews`, { query: { limit: 20 } }), [id]);
  const reviews = useResource(loadReviews, { items: [], meta: {} });

  if (profile.loading) return <ListingGridSkeleton label="Loading vendor..." />;
  if (profile.error) return <ErrorBanner error={profile.error} onRetry={profile.reload} />;

  const { vendor, listings } = profile.data;

  return (
    <div className="stack" style={{ maxWidth: '1000px', margin: '0 auto' }}>
      <Link to="/browse" className="back-link">
        <ArrowLeft size={15} /> Back to Catalog
      </Link>

      <div className="panel-box vendor-hero mb-0">
        {vendor.logoUrl && <img src={vendor.logoUrl} alt={vendor.businessName} className="vendor-logo" />}
        <div>
          <h1 className="panel-title big" style={{ marginBottom: '0.25rem' }}>
            {vendor.businessName}
          </h1>
          <p className="muted">
            <Star size={13} color="var(--color-marigold-500)" fill="var(--color-marigold-500)" />{' '}
            {vendor.ratingAvg || 'New'} ({vendor.ratingCount} reviews) • <MapPin size={13} /> Serves within{' '}
            {vendor.serviceRadiusKm} km • <ShieldCheck size={13} color="var(--color-success-700)" /> KYC verified • On
            Utsav Rent since {shortDate(vendor.createdAt)}
          </p>
          <div className="chip-row" style={{ marginTop: '0.5rem' }}>
            {vendor.vendorType.map((t) => (
              <span key={t} className="chip">
                {statusLabel(t)}
              </span>
            ))}
          </div>
          {vendor.description && <p style={{ marginTop: '0.75rem', lineHeight: 1.55 }}>{vendor.description}</p>}
        </div>
      </div>

      <div>
        <h2 className="panel-title">Listings ({listings.length})</h2>
        {listings.length === 0 ? (
          <Empty title="No live listings">This vendor has nothing listed right now.</Empty>
        ) : (
          <div className="listings-grid" style={{ marginTop: 0 }}>
            {listings.map((l) => (
              <Link key={l.id} to={`/listings/${l.id}`} className="product-card plain-link">
                <div className="card-image-wrapper">
                  <img src={imageOf(l)} alt={l.title} />
                  <span className="price-tag">
                    {l.type === 'rental' ? `${rupees(l.pricePerDay)}/day` : `from ${rupees(l.priceFrom)}`}
                  </span>
                </div>
                <div className="card-content">
                  <h3>{l.title}</h3>
                  <p>
                    <Star size={12} color="var(--color-marigold-500)" fill="var(--color-marigold-500)" />{' '}
                    {l.ratingAvg || 'New'} ({l.ratingCount})
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">Reviews</h2>
        <ErrorBanner error={reviews.error} />
        {reviews.data.items.length === 0 && <p className="muted">No reviews yet.</p>}
        {reviews.data.items.map((r) => (
          <div key={r.id} className="review-row">
            <strong>{'★'.repeat(r.rating)}</strong>{' '}
            <span className="muted">
              by {r.customer?.name} on {shortDate(r.createdAt)}
            </span>
            {r.text && <p>{r.text}</p>}
            {r.vendorReply && <p className="muted">Vendor reply: {r.vendorReply}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
