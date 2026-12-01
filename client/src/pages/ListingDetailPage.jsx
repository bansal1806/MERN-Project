import { useCallback, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Star, ShieldCheck, Truck, Calendar, ShoppingCart, Check, Package } from 'lucide-react';
import { api, apiList } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useResource } from '../hooks/useResource';
import { useTripDates } from '../hooks/useTripDates';
import { daysFromToday, imageOf, rupees, shortDate } from '../utils/format';
import { unitPriceFor } from '../utils/listingForm';
import { MAX_TRIP_DAYS } from '../utils/trip';
import { ErrorBanner } from '../components/Feedback';
import { DetailSkeleton } from '../components/ui/Skeleton';

export default function ListingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();

  const [qty, setQty] = useState(1);
  const tripDates = useTripDates();
  const { startDate, endDate, days } = tripDates;
  const [photo, setPhoto] = useState(0);
  const [added, setAdded] = useState(false);

  const loadListing = useCallback(() => api.get(`/listings/${id}`), [id]);
  const listing = useResource(loadListing);
  const loadReviews = useCallback(() => apiList(`/listings/${id}/reviews`, { query: { limit: 5 } }), [id]);
  const reviews = useResource(loadReviews, { items: [], meta: {} });

  const datesValid = tripDates.isValid;
  const loadAvailability = useCallback(
    () => (datesValid ? api.get(`/listings/${id}/availability`, { startDate, endDate }) : Promise.resolve(null)),
    [id, startDate, endDate, datesValid],
  );
  const availability = useResource(loadAvailability);

  if (listing.loading) return <DetailSkeleton label="Loading listing details..." />;
  if (listing.error) return <ErrorBanner error={listing.error} onRetry={listing.reload} />;

  const item = listing.data;
  const images = item.images?.length ? item.images : [{ url: imageOf(item) }];
  const freeQty = availability.data ? Math.min(...availability.data.days.map((d) => d.free)) : null;
  const vendor = item.vendorId;
  const isRental = item.type === 'rental';
  const unitPrice = unitPriceFor(item, qty);
  const minDays = item.minDays || 1;
  const maxDays = Math.min(item.maxDays || MAX_TRIP_DAYS, MAX_TRIP_DAYS);
  const daysAllowed = days >= minDays && days <= maxDays;
  const hasDamageChart = Object.values(item.damageChart ?? {}).some((v) => v > 0);

  const handleAdd = () => {
    addItem({ ...item, id: item.id, image: imageOf(item) }, qty);
    tripDates.save();
    setAdded(true);
    setTimeout(() => navigate('/cart'), 450);
  };

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto' }}>
      <Link to="/browse" className="back-link">
        <ArrowLeft size={15} /> Back to Catalog
      </Link>

      <div className="panel-box detail-grid">
        <div>
          <img src={images[photo]?.url} alt={item.title} className="detail-image" />
          {images.length > 1 && (
            <div className="thumb-row">
              {images.map((img, i) => (
                <button key={img.url} type="button" onClick={() => setPhoto(i)} className={i === photo ? 'active' : ''}>
                  <img src={img.url} alt={`${item.title} ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
          <div className="detail-badges">
            <span>
              <Star size={14} color="var(--color-marigold-500)" fill="var(--color-marigold-500)" />{' '}
              <strong>{item.ratingAvg || 'New'}</strong> ({item.ratingCount} reviews)
            </span>
            <span>
              <ShieldCheck size={14} color="var(--color-success-700)" /> Photo-verified handover
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <span className="card-category">{item.categoryId?.name}</span>
            <h1
              style={{
                fontSize: '1.45rem',
                fontWeight: '800',
                marginTop: '0.2rem',
              }}
            >
              {item.title}
            </h1>
            <p className="muted" style={{ marginTop: '0.2rem' }}>
              Vendor:{' '}
              <Link to={`/vendors/${vendor?.id || vendor?._id}`} className="strong">
                {vendor?.businessName} {vendor?.ratingAvg ? `(${vendor.ratingAvg}★)` : ''}
              </Link>
              {isRental && ` • ${item.quantity} units in stock`}
            </p>
            <p
              style={{
                fontSize: '0.86rem',
                color: 'var(--color-ink-soft)',
                lineHeight: 1.55,
                marginTop: '0.85rem',
              }}
            >
              {item.description}
            </p>
          </div>

          {isRental ? (
            <div className="booking-box">
              <div className="booking-box-head">
                <div>
                  <span style={{ fontSize: '1.35rem', fontWeight: '800' }}>{rupees(item.pricePerDay)}</span>
                  <span className="muted"> / day</span>
                </div>
                <span className="pill pill-wait">Deposit {rupees(item.depositPerUnit)}/unit</span>
              </div>

              <div className="form-grid-3">
                <label>
                  Quantity
                  <input
                    type="number"
                    min={1}
                    max={item.quantity}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  />
                </label>
                <label>
                  <span className="label-icon">
                    <Calendar size={13} /> Start date
                  </span>
                  <input
                    type="date"
                    min={daysFromToday(0)}
                    value={startDate}
                    onChange={(e) => tripDates.setStartDate(e.target.value)}
                  />
                </label>
                <label>
                  Days
                  <input
                    type="number"
                    min={minDays}
                    max={maxDays}
                    value={days}
                    onChange={(e) => tripDates.setDays(e.target.value)}
                  />
                </label>
              </div>

              <div className="availability-line">
                <Package size={14} />
                {!datesValid
                  ? 'Choose a start date from today onwards, for up to 60 days'
                  : availability.loading
                    ? 'Checking availability...'
                    : freeQty === null
                      ? 'Could not check availability'
                      : freeQty >= qty
                        ? `${freeQty} available from ${shortDate(startDate)} to ${shortDate(endDate)}`
                        : `Only ${freeQty} available for these dates`}
              </div>

              {!daysAllowed && (
                <p role="status" className="warn">
                  This item can be rented for {minDays} to {maxDays} days.{' '}
                  <button
                    type="button"
                    className="link-button strong"
                    onClick={() => tripDates.setDays(days < minDays ? minDays : maxDays)}
                  >
                    Use {days < minDays ? minDays : maxDays} days
                  </button>
                </p>
              )}

              {item.bulkPricing?.length > 0 && (
                <div className="tier-table">
                  <strong>Bulk prices</strong>
                  <span className={unitPrice === item.pricePerDay ? 'active' : ''}>
                    1+ units: {rupees(item.pricePerDay)}/day
                  </span>
                  {[...item.bulkPricing]
                    .sort((a, b) => a.minQty - b.minQty)
                    .map((t) => (
                      <span key={t.minQty} className={unitPrice === t.pricePerDay && qty >= t.minQty ? 'active' : ''}>
                        {t.minQty}+ units: {rupees(t.pricePerDay)}/day
                      </span>
                    ))}
                </div>
              )}

              <div className="booking-box-totals">
                <span>
                  Rent ({qty} × {days}d at {rupees(unitPrice)}): <strong>{rupees(unitPrice * qty * days)}</strong>
                </span>
                <span>
                  Deposit: <strong>{rupees((item.depositPerUnit || 0) * qty)}</strong>
                </span>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                className="btn-primary"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  padding: '0.75rem',
                }}
                disabled={
                  (user && user.role !== 'customer') ||
                  !datesValid ||
                  !daysAllowed ||
                  (freeQty !== null && freeQty < qty)
                }
              >
                {added ? (
                  <>
                    <Check size={16} /> Added! Opening Cart...
                  </>
                ) : (
                  <>
                    <ShoppingCart size={16} /> Add to Cart & Proceed
                  </>
                )}
              </button>
              {user && user.role !== 'customer' && <small className="muted">Log in as a customer to book.</small>}
            </div>
          ) : (
            <div className="booking-box">
              <p style={{ fontWeight: 800, fontSize: '1.1rem' }}>
                {rupees(item.priceFrom)} – {rupees(item.priceTo)}{' '}
                <span className="muted">{item.priceUnit?.replaceAll('_', ' ')}</span>
              </p>
              {item.capacity?.max && (
                <p className="muted">
                  {item.capacity.min ? `${item.capacity.min} to ${item.capacity.max}` : `Up to ${item.capacity.max}`}{' '}
                  guests
                </p>
              )}
              {item.packages?.length > 0 && (
                <div className="package-list">
                  {item.packages.map((pkg) => (
                    <div key={pkg.name} className="package-card">
                      <strong>{pkg.name}</strong>
                      <span className="accent">{rupees(pkg.price)}</span>
                      {pkg.includes?.length > 0 && (
                        <ul>
                          {pkg.includes.map((inc) => (
                            <li key={inc}>{inc}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {!user || user.role === 'customer' ? (
                <Link to="/quotes" className="btn-primary" style={{ justifyContent: 'center' }}>
                  Post a requirement for a quote
                </Link>
              ) : (
                <small className="muted">Only customers can request quotes.</small>
              )}
            </div>
          )}

          {isRental && (
            <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Truck size={14} color="var(--color-marigold-600)" />
              {item.delivery?.available ? 'Doorstep delivery available' : 'Self pickup only'}
              {item.setup?.available ? ' • Setup service available' : ''}
              {item.minDays > 1 ? ` • Minimum ${item.minDays} days` : ''}
            </p>
          )}
          {isRental && hasDamageChart && (
            <div className="damage-chart">
              <strong>Damage chart (per unit, taken from the deposit)</strong>
              {item.damageChart.minor > 0 && <span>Minor: {rupees(item.damageChart.minor)}</span>}
              {item.damageChart.major > 0 && <span>Major: {rupees(item.damageChart.major)}</span>}
              {item.damageChart.totalLoss > 0 && <span>Lost or destroyed: {rupees(item.damageChart.totalLoss)}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="panel-box">
        <h2
          style={{
            fontSize: '1.05rem',
            fontWeight: 800,
            marginBottom: '0.75rem',
          }}
        >
          Reviews
        </h2>
        <ErrorBanner error={reviews.error} />
        {reviews.data.items.length === 0 && <p className="muted">No reviews yet.</p>}
        {reviews.data.items.map((r) => (
          <div key={r.id} className="review-row">
            <strong>{'★'.repeat(r.rating)}</strong>{' '}
            <span className="muted">
              by {r.customer.name} on {shortDate(r.createdAt)}
            </span>
            {r.text && <p>{r.text}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
