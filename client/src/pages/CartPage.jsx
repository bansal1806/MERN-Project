import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShoppingBag, Trash2, ShieldCheck, Truck, Calendar, Tag, Wallet, MapPin } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useResource } from '../hooks/useResource';
import { useTripDates } from '../hooks/useTripDates';
import { api } from '../services/api';
import { payOrder } from '../services/payments';
import { daysFromToday, rupees } from '../utils/format';
import { unitPriceFor } from '../utils/listingForm';
import { ErrorBanner } from '../components/Feedback';

function Row({ label, value, strong }) {
  return (
    <div className={`summary-row ${strong ? 'strong' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function CartPage() {
  const { user } = useAuth();
  const { items, setQty, clear } = useCart();
  const navigate = useNavigate();

  const { startDate, days, setStartDate, setDays, isValid: datesValid } = useTripDates();
  const [delivery, setDelivery] = useState(true);
  const [setup, setSetup] = useState(false);
  const [protection, setProtection] = useState(true);
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState(null);
  const [useCredit, setUseCredit] = useState(false);
  const [addressId, setAddressId] = useState('');
  const [saved, setSaved] = useState({ order: null, preview: null, error: null });
  const lastSave = useRef(Promise.resolve());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const loadProfile = useCallback(() => api.get('/users/me'), []);
  const profile = useResource(loadProfile);
  const addresses = profile.data?.addresses ?? [];
  const chosenAddress = addressId || addresses[0]?.id || '';

  const order = useMemo(
    () => ({
      items: items.map((i) => ({ listingId: i.listingId, qty: i.qty })),
      startDate,
      days,
      fulfilment: { delivery, setup },
      protection,
      couponCode,
      useCredit,
      eventAddressId: chosenAddress || null,
    }),
    [items, startDate, days, delivery, setup, protection, couponCode, useCredit, chosenAddress],
  );

  useEffect(() => {
    if (submitting || !datesValid) return undefined;
    let active = true;
    const save = async () => {
      if (!active) return;
      try {
        const preview = await api.put('/cart', order);
        if (active) setSaved({ order, preview, error: null });
      } catch (error) {
        if (active) setSaved((previous) => ({ ...previous, order, error }));
      }
    };
    const timer = setTimeout(() => {
      lastSave.current = lastSave.current.then(save);
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [order, submitting, datesValid]);

  const { preview } = saved;
  const isSaved = datesValid && saved.order === order;
  const syncError = datesValid ? saved.error : 'Choose a start date from today onwards, for up to 60 days.';

  const handleCheckout = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const { bookings, razorpayOrder } = await api.post('/bookings/checkout', {});
      clear();
      try {
        await payOrder(razorpayOrder, {
          user,
          description: `Utsav Rent booking ${bookings.map((b) => b.bookingNo).join(', ')}`,
        });
        navigate('/bookings', {
          state: {
            message: 'Payment received. The vendor has 6 hours to accept your booking.',
          },
        });
      } catch (payErr) {
        navigate('/bookings', {
          state: {
            message: `${payErr.message}. Your booking is saved; finish paying from My Bookings within 30 minutes.`,
          },
        });
      }
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="panel-box empty-box">
        <ShoppingBag size={42} color="var(--color-ink-muted)" />
        <h2 style={{ fontSize: '1.25rem', fontWeight: '800' }}>Your Rental Cart is Empty</h2>
        <p className="muted">Browse backdrops, stage lights, seating, and catering gear in Jaipur.</p>
        <Link to="/browse" className="btn-primary">
          Explore Catalog
        </Link>
      </div>
    );
  }

  const totals = preview?.totals;
  const vendorErrors = preview?.vendors?.filter((v) => v.error) ?? [];
  const canPay = isSaved && Boolean(totals) && vendorErrors.length === 0 && Boolean(chosenAddress) && !syncError;

  return (
    <div className="two-column">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="panel-box mb-0">
          <h1
            style={{
              fontSize: '1.25rem',
              fontWeight: '800',
              marginBottom: '1rem',
            }}
          >
            Rental Cart ({items.length})
          </h1>

          <div className="cart-dates">
            <label>
              <span className="label-icon">
                <Calendar size={14} color="var(--color-marigold-600)" /> Start
              </span>
              <input
                type="date"
                min={daysFromToday(0)}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <label>
              Days
              <input type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
            </label>
          </div>

          {items.map((item) => (
            <div key={item.listingId} className="cart-line">
              <div className="cart-line-info">
                <img src={item.image} alt={item.title} />
                <div>
                  <h3>{item.title}</h3>
                  <p className="muted">
                    {rupees(unitPriceFor(item, item.qty))}/day
                    {unitPriceFor(item, item.qty) < item.pricePerDay ? ' (bulk price)' : ''} • Deposit{' '}
                    {rupees(item.depositPerUnit)}
                  </p>
                </div>
              </div>
              <div className="qty-controls">
                <button type="button" onClick={() => setQty(item.listingId, item.qty - 1)} aria-label="Decrease">
                  -
                </button>
                <span>{item.qty}</span>
                <button
                  type="button"
                  onClick={() => setQty(item.listingId, Math.min(item.maxQty || 999, item.qty + 1))}
                  aria-label="Increase"
                >
                  +
                </button>
                <button type="button" onClick={() => setQty(item.listingId, 0)} className="danger-icon" title="Remove">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="panel-box mb-0">
          <h3 className="panel-title">
            <MapPin size={15} color="var(--color-marigold-600)" /> Event address
          </h3>
          {addresses.length === 0 ? (
            <p className="muted">
              Add your event address in <Link to="/profile">your profile</Link> before paying.
            </p>
          ) : (
            <select
              aria-label="Event address"
              value={chosenAddress}
              onChange={(e) => setAddressId(e.target.value)}
              className="full-select"
            >
              {addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}: {a.line1}
                  {a.pincode ? `, ${a.pincode}` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="panel-box toggle-list mb-0">
          <h3 className="panel-title">Fulfilment, protection and savings</h3>
          <label>
            <span>
              <Truck size={15} color="var(--color-marigold-600)" /> Doorstep delivery and pickup
            </span>
            <input type="checkbox" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} />
          </label>
          <label>
            <span>On-site installation and setup</span>
            <input type="checkbox" checked={setup} onChange={(e) => setSetup(e.target.checked)} />
          </label>
          <label>
            <span>
              <ShieldCheck size={15} color="var(--color-success-700)" /> Damage protection (5%, covers up to ₹5,000)
            </span>
            <input type="checkbox" checked={protection} onChange={(e) => setProtection(e.target.checked)} />
          </label>
          {preview?.creditBalance > 0 && (
            <label>
              <span>
                <Wallet size={15} color="var(--color-success-700)" /> Use my Utsav credit (
                {rupees(preview.creditBalance)})
              </span>
              <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
            </label>
          )}
          <form
            className="coupon-row"
            onSubmit={(e) => {
              e.preventDefault();
              setCouponCode(couponInput.trim().toUpperCase() || null);
            }}
          >
            <Tag size={15} color="var(--color-marigold-600)" />
            <input
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Coupon code"
              aria-label="Coupon code"
            />
            <button type="submit" className="btn-dark small">
              Apply
            </button>
            {couponCode && (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setCouponCode(null);
                  setCouponInput('');
                }}
              >
                Remove
              </button>
            )}
          </form>
          {preview?.couponError && <small className="warn">{preview.couponError.message}</small>}
          {couponCode && !preview?.couponError && totals?.discount > 0 && (
            <small className="good">{couponCode} applied</small>
          )}
        </div>
      </div>

      <div className="panel-box sticky-summary mb-0">
        <h2
          style={{
            fontSize: '1.05rem',
            fontWeight: '800',
            marginBottom: '0.85rem',
          }}
        >
          Escrow Payment Summary
        </h2>
        <ErrorBanner error={error || syncError} reveal={Boolean(error)} />
        {vendorErrors.map((v) => (
          <ErrorBanner key={v.vendorId} error={`${v.businessName}: ${v.error.message}`} />
        ))}

        {preview?.vendors
          ?.filter((v) => v.amounts)
          .map((v) => (
            <div key={v.vendorId} className="vendor-split">
              <strong>{v.businessName}</strong>
              <Row label={`Rent (${v.days} days)`} value={rupees(v.amounts.rent)} />
              {v.amounts.deliveryFee > 0 && <Row label="Delivery" value={rupees(v.amounts.deliveryFee)} />}
              {v.amounts.setupFee > 0 && <Row label="Setup" value={rupees(v.amounts.setupFee)} />}
            </div>
          ))}

        {totals ? (
          <div className="summary">
            <Row label="Rent" value={rupees(totals.rent)} />
            <Row label="Delivery and setup" value={rupees(totals.deliveryFee + totals.setupFee)} />
            <Row label="Damage protection" value={rupees(totals.protectionFee)} />
            <Row label="Convenience fee" value={rupees(totals.convenienceFee)} />
            <Row label="GST on platform fees" value={rupees(totals.gst)} />
            <Row label="Refundable deposit" value={rupees(totals.deposit)} />
            {totals.discount > 0 && <Row label="Coupon discount" value={`- ${rupees(totals.discount)}`} />}
            {totals.creditUsed > 0 && <Row label="Credit used" value={`- ${rupees(totals.creditUsed)}`} />}
            <Row label="Total payable" value={rupees(totals.total)} strong />
          </div>
        ) : (
          <p className="muted">Calculating prices...</p>
        )}

        <button
          type="button"
          disabled={submitting || !canPay}
          onClick={handleCheckout}
          className="btn-primary"
          style={{
            width: '100%',
            justifyContent: 'center',
            padding: '0.75rem',
            marginTop: '1rem',
          }}
        >
          {submitting ? 'Opening Razorpay...' : datesValid && !isSaved ? 'Updating prices...' : 'Pay with Razorpay'}
        </button>
        <small className="muted">
          Money is held in escrow until delivery. The deposit comes back after a good return.
        </small>
      </div>
    </div>
  );
}
