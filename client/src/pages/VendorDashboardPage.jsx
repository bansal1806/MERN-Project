import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  CalendarDays,
  ClipboardList,
  FileText,
  Pause,
  Play,
  Check,
  X,
  Truck,
  RotateCcw,
  MessageCircle,
  IndianRupee,
  Scale,
  UserCog,
  ExternalLink,
  Pencil,
  BellRing,
} from 'lucide-react';
import { api, apiList } from '../services/api';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { useUi } from '../hooks/useUi';
import { dateRange, daysFromToday, imageOf, itemsTitle, rupees, shortDate, toPaise } from '../utils/format';
import { Empty, ErrorBanner, Loading, StatusPill } from '../components/Feedback';
import PhotoUploader from '../components/PhotoUploader';
import DashboardLayout from '../components/DashboardLayout';
import ChatPanel from '../components/ChatPanel';
import DisputePanel from '../components/DisputePanel';
import AddressSearch from '../components/AddressSearch';
import ListingEditor from '../components/ListingEditor';

const GROUPS = [
  {
    title: 'Work',
    items: [
      {
        id: 'home',
        label: 'Today',
        icon: LayoutDashboard,
        description: 'New requests, deliveries and pickups that need you.',
      },
      {
        id: 'orders',
        label: 'Orders',
        icon: ClipboardList,
        description: 'Accept orders, then record deliveries and returns.',
      },
      {
        id: 'quotes',
        label: 'Quote requests',
        shortLabel: 'Quotes',
        icon: FileText,
        description: 'Send prices for events near you.',
      },
    ],
  },
  {
    title: 'Shop',
    items: [
      {
        id: 'listings',
        label: 'Listings',
        icon: Package,
        description: 'Add items and update prices, photos and stock.',
      },
      {
        id: 'calendar',
        label: 'Calendar',
        icon: CalendarDays,
        description: 'See your stock and block days you are not available.',
      },
      {
        id: 'profile',
        label: 'Shop profile',
        icon: UserCog,
        description: 'Update your shop, service area and payout details.',
      },
    ],
  },
  {
    title: 'Money',
    items: [
      {
        id: 'earnings',
        label: 'Earnings',
        icon: IndianRupee,
        description: 'What you have been paid and what is still to come.',
      },
    ],
  },
];
const SECTION_IDS = GROUPS.flatMap((group) => group.items.map((item) => item.id));
const QUICK_IDS = ['home', 'orders', 'listings', 'quotes'];
const MIN_PHOTOS = 3;
const PATH_TABS = { bookings: 'orders', requirements: 'quotes' };

function useVendorTab() {
  const location = useLocation();
  const parts = location.pathname.split('/').filter(Boolean);
  const first = parts[1] ?? '';
  const tab = PATH_TABS[first] ?? (SECTION_IDS.includes(first) ? first : 'home');
  return { tab, focusId: parts[2] ?? null };
}

function Earnings() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const load = useCallback(() => api.get('/vendor/earnings', { month }), [month]);
  const earnings = useResource(load);

  if (earnings.loading) return <Loading label="Loading earnings..." />;
  if (earnings.error) return <ErrorBanner error={earnings.error} onRetry={earnings.reload} />;
  const e = earnings.data;

  return (
    <div className="stack">
      <label className="inline-form">
        Month
        <input type="month" value={month} onChange={(ev) => setMonth(ev.target.value)} />
      </label>
      <div className="stat-grid">
        <div className="stat-card">
          <span>Payout this month</span>
          <strong>{rupees(e.month.payout)}</strong>
          <small>{e.month.bookings} bookings</small>
        </div>
        <div className="stat-card">
          <span>Paid out so far</span>
          <strong>{rupees(e.paid.payout)}</strong>
          <small>{e.paid.bookings} bookings</small>
        </div>
        <div className="stat-card">
          <span>Upcoming payouts</span>
          <strong>{rupees(e.upcoming.payout)}</strong>
          <small>{e.upcoming.bookings} bookings</small>
        </div>
        <div className="stat-card">
          <span>Commission rate</span>
          <strong>{Math.round((e.commissionRate ?? 0) * 100)}%</strong>
          <small>Commission {rupees(e.paid.commission + e.upcoming.commission)}</small>
        </div>
      </div>
    </div>
  );
}

function HomeRow({ booking, note, onOpen }) {
  return (
    <button type="button" className="list-row home-row" onClick={() => onOpen(booking)}>
      <span style={{ flex: 1, textAlign: 'left' }}>
        <strong>{booking.bookingNo}</strong> • {itemsTitle(booking)}
        <br />
        <small className="muted">
          {note} • {booking.customer?.name}
          {booking.eventAddress?.line1 ? ` • ${booking.eventAddress.line1}` : ''}
        </small>
      </span>
      <StatusPill status={booking.status} />
    </button>
  );
}

function Home({ onOpenOrder }) {
  const load = useCallback(() => apiList('/vendor/bookings', { query: { limit: 50 } }), []);
  const orders = useResource(load, { items: [], meta: {} });
  const { reload } = orders;
  const onStatus = useCallback(() => reload(), [reload]);
  useSocketEvent('booking:status', onStatus);
  const [today] = useState(() => daysFromToday(0));
  const [tomorrow] = useState(() => daysFromToday(1));

  if (orders.loading) return <Loading label="Loading today's work..." />;
  const items = orders.data.items;
  const dayOf = (value) => String(value).slice(0, 10);
  const soon = (value) => [today, tomorrow].includes(dayOf(value));
  const pending = items.filter((b) => b.status === 'pending_vendor');
  const deliveries = items.filter((b) => b.status === 'confirmed' && soon(b.startDate));
  const overdue = items.filter((b) => b.status === 'confirmed' && dayOf(b.startDate) < today);
  const pickups = items.filter((b) => b.status === 'in_use' && dayOf(b.endDate) <= tomorrow);
  const when = (value) =>
    dayOf(value) === today ? 'today' : dayOf(value) === tomorrow ? 'tomorrow' : shortDate(value);

  return (
    <div className="stack">
      <ErrorBanner error={orders.error} onRetry={reload} />
      <div className="stat-grid">
        <div className="stat-card">
          <span>Waiting for you</span>
          <strong>{pending.length}</strong>
          <small>Accept within 6 hours or they auto-cancel</small>
        </div>
        <div className="stat-card">
          <span>Deliveries today and tomorrow</span>
          <strong>{deliveries.length + overdue.length}</strong>
          <small>Upload 3 delivery photos at handover</small>
        </div>
        <div className="stat-card">
          <span>Pickups due</span>
          <strong>{pickups.length}</strong>
          <small>Upload return photos and mark condition</small>
        </div>
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">
          <BellRing size={16} color="var(--color-marigold-600)" /> New booking requests
        </h2>
        {pending.length === 0 ? (
          <p className="muted">No requests waiting.</p>
        ) : (
          pending.map((b) => (
            <HomeRow key={b.id} booking={b} note={`Starts ${when(b.startDate)}`} onOpen={onOpenOrder} />
          ))
        )}
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">
          <Truck size={16} color="var(--color-marigold-600)" /> Deliveries and pickups
        </h2>
        {deliveries.length + pickups.length + overdue.length === 0 ? (
          <p className="muted">Nothing to deliver or pick up today or tomorrow.</p>
        ) : (
          <>
            {overdue.map((b) => (
              <HomeRow
                key={b.id}
                booking={b}
                note={`Delivery overdue since ${shortDate(b.startDate)}`}
                onOpen={onOpenOrder}
              />
            ))}
            {deliveries.map((b) => (
              <HomeRow key={b.id} booking={b} note={`Deliver ${when(b.startDate)}`} onOpen={onOpenOrder} />
            ))}
            {pickups.map((b) => (
              <HomeRow key={b.id} booking={b} note={`Pick up ${when(b.endDate)}`} onOpen={onOpenOrder} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function OrderCard({ booking, focused, onDone, setError, onChat, onDispute }) {
  const { toast, ask } = useUi();
  const [photos, setPhotos] = useState([]);
  const [condition, setCondition] = useState('good');
  const [claim, setClaim] = useState('');
  const st = booking.status;
  const urls = photos.map((p) => p.url).filter(Boolean);

  const run = async (fn, success) => {
    setError(null);
    try {
      await fn();
      toast(success);
      setPhotos([]);
      onDone();
    } catch (err) {
      setError(err);
    }
  };

  const reject = async () => {
    const reason = await ask({
      title: `Reject ${booking.bookingNo}?`,
      message: 'The customer gets a full refund.',
      label: 'Why are you rejecting this booking?',
      minLength: 3,
      confirmLabel: 'Reject booking',
      danger: true,
    });
    if (reason !== null)
      run(() => api.post(`/vendor/bookings/${booking.id}/reject`, { reason }), 'Booking rejected and refunded.');
  };

  return (
    <div className={`panel-box ${focused ? 'focused' : ''}`} style={{ marginBottom: 0 }}>
      <div className="booking-head">
        <div>
          <span className="booking-no">{booking.bookingNo}</span>
          <h3>{itemsTitle(booking)}</h3>
          <p className="muted">
            {dateRange(booking.startDate, booking.endDate)} • {booking.customer?.name}
            {booking.customer?.phone ? ` • ${booking.customer.phone}` : ''}
          </p>
          <p className="muted">
            {booking.eventAddress?.line1 ? `${booking.eventAddress.line1}, ` : ''}
            {booking.eventAddress?.city} {booking.eventAddress?.pincode}
          </p>
          <p className="small">
            Your payout: <strong>{rupees(booking.amounts?.vendorPayout)}</strong>
          </p>
        </div>
        <StatusPill status={st} />
      </div>

      {['confirmed', 'in_use', 'returned'].includes(st) && (
        <PhotoUploader
          purpose="handover"
          value={photos}
          onChange={setPhotos}
          max={10}
          label={st === 'confirmed' ? 'Delivery photos' : 'Return photos'}
        />
      )}
      {['in_use', 'returned'].includes(st) && booking.source !== 'quote' && (
        <div className="inline-form">
          <select value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Condition">
            <option value="good">Returned in good condition</option>
            <option value="damaged">Damaged or missing items</option>
          </select>
          {condition === 'damaged' && (
            <input
              type="number"
              min={1}
              placeholder="Claim ₹"
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
            />
          )}
        </div>
      )}

      <div className="action-row">
        {st === 'pending_vendor' && (
          <>
            <button
              type="button"
              className="btn-primary"
              onClick={() => run(() => api.post(`/vendor/bookings/${booking.id}/accept`), 'Booking accepted.')}
            >
              <Check size={14} /> Accept
            </button>
            <button type="button" className="btn-danger-soft" onClick={reject}>
              <X size={14} /> Reject
            </button>
          </>
        )}
        {st === 'confirmed' && (
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              run(
                () =>
                  api.post(`/vendor/bookings/${booking.id}/deliver`, {
                    photos: urls,
                  }),
                'Marked as delivered.',
              )
            }
          >
            <Truck size={14} /> {booking.source === 'quote' ? 'Mark service delivered' : 'Mark delivered'}
          </button>
        )}
        {st === 'in_use' && booking.source !== 'quote' && (
          <button
            type="button"
            className="btn-primary"
            disabled={urls.length < MIN_PHOTOS}
            title={urls.length < MIN_PHOTOS ? `Upload at least ${MIN_PHOTOS} return photos` : undefined}
            onClick={() =>
              run(
                () =>
                  api.post(`/vendor/bookings/${booking.id}/return`, {
                    photos: urls,
                    condition,
                    ...(condition === 'damaged' && claim ? { claimAmount: toPaise(claim) } : {}),
                  }),
                'Return recorded.',
              )
            }
          >
            <RotateCcw size={14} /> Record return ({urls.length}/{MIN_PHOTOS} photos)
          </button>
        )}
        {st === 'returned' && (
          <button
            type="button"
            className="btn-dark"
            onClick={() =>
              run(
                () =>
                  api.post(`/vendor/bookings/${booking.id}/condition`, {
                    condition,
                    ...(urls.length ? { photos: urls } : {}),
                    ...(condition === 'damaged' && claim ? { claimAmount: toPaise(claim) } : {}),
                  }),
                'Condition saved.',
              )
            }
          >
            Confirm condition
          </button>
        )}
        {!['awaiting_payment', 'cancelled'].includes(st) && (
          <button type="button" className="btn-outline" onClick={() => onChat(booking)}>
            <MessageCircle size={14} /> Chat
          </button>
        )}
        {(st === 'disputed' || booking.damageClaim?.status === 'disputed') && (
          <button type="button" className="btn-outline" onClick={() => onDispute(booking)}>
            <Scale size={14} /> View dispute
          </button>
        )}
      </div>
    </div>
  );
}

function Orders({ focusId, onChat, onDispute, onChanged }) {
  const [error, setError] = useState(null);
  const load = useCallback(() => apiList('/vendor/bookings', { query: { limit: 50 } }), []);
  const orders = useResource(load, { items: [], meta: {} });
  const { reload } = orders;
  const onStatus = useCallback(() => reload(), [reload]);
  useSocketEvent('booking:status', onStatus);

  if (orders.loading) return <Loading label="Loading orders..." />;
  const items = focusId
    ? [...orders.data.items].sort((a, b) => (a.id === focusId ? -1 : b.id === focusId ? 1 : 0))
    : orders.data.items;
  return (
    <div className="stack">
      <ErrorBanner error={orders.error || error} onRetry={orders.error ? reload : undefined} />
      {orders.data.items.length === 0 && <Empty title="No orders yet">Bookings from customers appear here.</Empty>}
      {focusId && !items.some((b) => b.id === focusId) && (
        <p className="warn">That booking is not in your latest 50 orders.</p>
      )}
      {items.map((b) => (
        <OrderCard
          key={b.id}
          booking={b}
          focused={b.id === focusId}
          onDone={() => {
            reload();
            onChanged();
          }}
          setError={setError}
          onChat={onChat}
          onDispute={onDispute}
        />
      ))}
    </div>
  );
}

function Listings({ categories }) {
  const [error, setError] = useState(null);
  const { toast } = useUi();
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => apiList('/vendor/listings', { query: { limit: 50 } }), []);
  const listings = useResource(load, { items: [], meta: {} });

  const setStatus = async (listing, status) => {
    setError(null);
    try {
      await api.patch(`/vendor/listings/${listing.id}`, { status });
      listings.reload();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="stack">
      {editing ? (
        <ListingEditor
          key={editing.id}
          categories={categories}
          listing={editing}
          onCancel={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            toast(`${saved.title} saved.`);
            listings.reload();
          }}
        />
      ) : (
        <ListingEditor
          categories={categories}
          onSaved={(saved) => {
            toast(`${saved.title} sent for review.`);
            listings.reload();
          }}
        />
      )}
      <ErrorBanner error={listings.error || error} />
      {listings.loading ? (
        <Loading />
      ) : listings.data.items.length === 0 ? (
        <Empty title="No listings yet">Add your first item above.</Empty>
      ) : (
        <div className="vendor-listings">
          {listings.data.items.map((l) => (
            <div key={l.id} className="list-row">
              <img src={imageOf(l)} alt={l.title} className="row-thumb" />
              <span style={{ flex: 1 }}>
                <strong>{l.title}</strong>
                <br />
                <small className="muted">
                  {l.type === 'rental'
                    ? `${rupees(l.pricePerDay)}/day • ${l.quantity} units${l.bulkPricing?.length ? ` • ${l.bulkPricing.length} bulk prices` : ''}`
                    : `${rupees(l.priceFrom)} – ${rupees(l.priceTo)}`}
                </small>
                {l.status === 'rejected' && l.statusReason && (
                  <small className="warn"> • Rejected: {l.statusReason}</small>
                )}
              </span>
              <StatusPill status={l.status} />
              <button
                type="button"
                className="btn-outline small"
                onClick={() => {
                  setEditing(l);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <Pencil size={12} /> Edit
              </button>
              {l.status === 'active' && (
                <button type="button" className="btn-outline small" onClick={() => setStatus(l, 'paused')}>
                  <Pause size={12} /> Pause
                </button>
              )}
              {l.status === 'paused' && (
                <button type="button" className="btn-outline small" onClick={() => setStatus(l, 'active')}>
                  <Play size={12} /> Resume
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Calendar() {
  const loadListings = useCallback(() => apiList('/vendor/listings', { query: { limit: 50 } }), []);
  const listings = useResource(loadListings, { items: [], meta: {} });
  const rentals = listings.data.items.filter((l) => l.type === 'rental');
  const [picked, setPicked] = useState('');
  const listingId = picked || rentals[0]?.id || '';

  if (listings.loading) return <Loading />;
  if (rentals.length === 0)
    return <Empty title="No rental listings">Add a rental listing to manage its calendar.</Empty>;

  return (
    <div className="panel-box stack mb-0">
      <select
        className="full-select"
        value={listingId}
        onChange={(e) => setPicked(e.target.value)}
        aria-label="Listing"
      >
        {rentals.map((l) => (
          <option key={l.id} value={l.id}>
            {l.title}
          </option>
        ))}
      </select>
      <ListingCalendar key={listingId} listingId={listingId} />
    </div>
  );
}

function ListingCalendar({ listingId }) {
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState(null);
  const { toast } = useUi();
  const [range] = useState(() => ({
    startDate: daysFromToday(0),
    endDate: daysFromToday(27),
  }));
  const loadDays = useCallback(() => api.get(`/vendor/listings/${listingId}/availability`, range), [listingId, range]);
  const calendar = useResource(loadDays);

  const block = async () => {
    setError(null);
    try {
      await api.post(`/vendor/listings/${listingId}/blocks`, {
        dates: selected,
        reason: 'Blocked by vendor',
      });
      toast(`${selected.length} day${selected.length === 1 ? '' : 's'} blocked.`);
      setSelected([]);
      calendar.reload();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="stack">
      <ErrorBanner error={error || calendar.error} />
      {calendar.loading || !calendar.data ? (
        <Loading />
      ) : (
        <div className="calendar-grid">
          {calendar.data.days.map((d) => {
            const isSelected = selected.includes(d.date);
            return (
              <button
                key={d.date}
                type="button"
                className={`calendar-day ${d.free === 0 ? 'full' : ''} ${isSelected ? 'selected' : ''}`}
                onClick={() => setSelected(isSelected ? selected.filter((s) => s !== d.date) : [...selected, d.date])}
              >
                <strong>{shortDate(d.date)}</strong>
                <small>{d.free} free</small>
                {d.booked > 0 && <small>{d.booked} booked</small>}
                {d.blocked > 0 && <small>{d.blocked} blocked</small>}
              </button>
            );
          })}
        </div>
      )}
      <button type="button" className="btn-dark" disabled={selected.length === 0} onClick={block}>
        Block {selected.length || ''} selected day
        {selected.length === 1 ? '' : 's'} (maintenance or offline booking)
      </button>
    </div>
  );
}

function QuoteRequest({ requirement, focused, onDone, onChat, setError }) {
  const { toast } = useUi();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const quote = requirement.myQuote;
  const last = quote?.rounds?.[quote.rounds.length - 1];
  const myTurn = quote && ['sent', 'countered'].includes(quote.status) && last?.by === 'customer';

  const send = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      if (quote)
        await api.post(`/quotes/${quote._id || quote.id}/counter`, {
          amount: toPaise(amount),
          message: note || undefined,
        });
      else
        await api.post(`/requirements/${requirement.id}/quotes`, {
          amount: toPaise(amount),
          message: note || undefined,
        });
      toast(quote ? 'Counter-offer sent.' : 'Quote sent to the customer.');
      setAmount('');
      setNote('');
      onDone();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className={`panel-box ${focused ? 'focused' : ''}`} style={{ marginBottom: 0 }}>
      <div className="booking-head">
        <div>
          <span className="accent small">
            {shortDate(requirement.eventDate)} • {requirement.guests ?? '?'} guests • {requirement.distanceKm} km away
          </span>
          <h3>{requirement.eventType}</h3>
          <p className="muted">{requirement.details}</p>
          {requirement.budgetMax > 0 && (
            <p className="small">
              Budget {rupees(requirement.budgetMin)} – {rupees(requirement.budgetMax)}
            </p>
          )}
        </div>
        {quote && <StatusPill status={quote.status} />}
      </div>
      {quote && (
        <ul className="rounds">
          {quote.rounds.map((r, i) => (
            <li key={`${r.at}-${i}`}>
              <strong>{r.by === 'vendor' ? 'You' : 'Customer'}:</strong> {rupees(r.amount)}{' '}
              {r.message ? `— ${r.message}` : ''}
            </li>
          ))}
        </ul>
      )}
      {(!quote || myTurn) && (
        <form onSubmit={send} className="inline-form">
          <input
            type="number"
            min={1}
            required
            placeholder="Your price ₹"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <input placeholder="What is included" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="submit" className="btn-primary">
            <IndianRupee size={13} /> {quote ? 'Counter' : 'Send quote'}
          </button>
        </form>
      )}
      {quote && (
        <button type="button" className="btn-outline" onClick={() => onChat(quote)}>
          <MessageCircle size={14} /> Chat with customer
        </button>
      )}
    </div>
  );
}

function Quotes({ focusId, onChat }) {
  const [error, setError] = useState(null);
  const load = useCallback(() => apiList('/requirements', { query: { limit: 50 } }), []);
  const requests = useResource(load, { items: [], meta: {} });
  const { reload } = requests;
  const onUpdate = useCallback(() => reload(), [reload]);
  useSocketEvent('quote:updated', onUpdate);

  if (requests.loading) return <Loading label="Loading nearby requirements..." />;
  return (
    <div className="stack">
      <ErrorBanner error={requests.error || error} />
      {requests.data.items.length === 0 && (
        <Empty title="No open requirements nearby">
          Customers' event requirements in your service area show up here.
        </Empty>
      )}
      {requests.data.items.map((r) => (
        <QuoteRequest
          key={r.id}
          requirement={r}
          focused={String(r.id) === focusId || String(r.myQuote?._id) === focusId}
          onDone={reload}
          onChat={onChat}
          setError={setError}
        />
      ))}
    </div>
  );
}

function ShopProfile({ vendor, onSaved }) {
  const [form, setForm] = useState({
    description: vendor.description || '',
    address: vendor.address || '',
    location: null,
    serviceRadiusKm: vendor.serviceRadiusKm || 15,
    upiId: vendor.payout?.upiId || '',
    bankLast4: vendor.payout?.bankLast4 || '',
  });
  const [logo, setLogo] = useState(vendor.logoUrl ? [{ url: vendor.logoUrl }] : []);
  const [error, setError] = useState(null);
  const { toast } = useUi();
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    const payout = {
      ...(form.upiId ? { upiId: form.upiId } : {}),
      ...(form.bankLast4 ? { bankLast4: form.bankLast4 } : {}),
    };
    try {
      await api.patch('/vendors/me', {
        description: form.description,
        address: form.address,
        serviceRadiusKm: Number(form.serviceRadiusKm),
        ...(form.location ? { location: form.location } : {}),
        ...(logo[0]?.url ? { logoUrl: logo[0].url } : {}),
        ...(Object.keys(payout).length ? { payout } : {}),
      });
      toast('Shop profile saved.');
      onSaved();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={save} className="panel-box stack mb-0">
      <div className="booking-head">
        <h2 className="panel-title mb-0">
          <UserCog size={17} color="var(--color-marigold-600)" /> Shop profile
        </h2>
        <Link to={`/vendors/${vendor.id}`} className="btn-outline small">
          <ExternalLink size={12} /> Public page
        </Link>
      </div>
      <ErrorBanner error={error} />
      <div>
        <p className="small strong">Logo</p>
        <PhotoUploader
          purpose="avatar"
          value={logo}
          onChange={(files) => setLogo(files.slice(-1))}
          max={1}
          label="Logo"
        />
      </div>
      <label>
        About your business
        <textarea rows={3} value={form.description} onChange={set('description')} />
      </label>
      <AddressSearch
        onPick={(r) =>
          setForm({ ...form, location: { lat: r.lat, lng: r.lng }, address: r.label.split(',').slice(0, 3).join(',') })
        }
      />
      <div className="form-grid">
        <label>
          Shop address {form.location && <span className="good">(new location set)</span>}
          <input required minLength={5} value={form.address} onChange={set('address')} />
        </label>
        <label>
          Service radius (km)
          <input type="number" min={1} max={100} value={form.serviceRadiusKm} onChange={set('serviceRadiusKm')} />
        </label>
        <label>
          UPI id for payouts
          <input value={form.upiId} onChange={set('upiId')} placeholder="shopname@okhdfc" />
        </label>
        <label>
          Bank account (last 4 digits)
          <input pattern="\d{4}" maxLength={4} value={form.bankLast4} onChange={set('bankLast4')} />
        </label>
      </div>
      <button type="submit" className="btn-primary">
        Save shop profile
      </button>
    </form>
  );
}

async function loadCounts() {
  const { meta } = await apiList('/vendor/bookings', { query: { status: 'pending_vendor', limit: 1 } });
  return { orders: meta.total };
}

export default function VendorDashboardPage() {
  const { tab, focusId } = useVendorTab();
  const navigate = useNavigate();
  const [chat, setChat] = useState(null);
  const [disputeOf, setDisputeOf] = useState(null);
  const loadVendor = useCallback(() => api.get('/vendors/me'), []);
  const vendor = useResource(loadVendor);
  const loadCategories = useCallback(() => api.get('/categories'), []);
  const categories = useResource(loadCategories, []);
  const { data: counts, reload: refreshCounts } = useResource(loadCounts, {});
  useSocketEvent('booking:status', refreshCounts);

  if (vendor.loading) return <Loading label="Loading your vendor account..." />;
  if (vendor.error) {
    const needsOnboarding = [403, 404].includes(vendor.error.status);
    return (
      <div className="panel-box">
        <ErrorBanner error={vendor.error} onRetry={needsOnboarding ? undefined : vendor.reload} />
        {needsOnboarding && (
          <Link to="/vendor/onboarding" className="btn-primary">
            Go to vendor onboarding
          </Link>
        )}
      </div>
    );
  }

  const v = vendor.data;
  const openChat = (thing) =>
    setChat({
      id: thing._id || thing.id,
      title: thing.bookingNo ? `Chat about ${thing.bookingNo}` : 'Chat with customer',
    });

  return (
    <DashboardLayout
      name="Vendor"
      title={v.businessName}
      subtitle={`${v.ratingAvg ? `${v.ratingAvg}★ (${v.ratingCount})` : 'No reviews yet'} • ${v.serviceRadiusKm} km radius`}
      status={<StatusPill status={v.status} />}
      basePath="/vendor"
      homeId="home"
      groups={GROUPS}
      quickIds={QUICK_IDS}
      active={tab}
      counts={counts}
    >
      {tab === 'home' && <Home onOpenOrder={(b) => navigate(`/vendor/bookings/${b.id}`)} />}
      {tab === 'earnings' && <Earnings />}
      {tab === 'orders' && (
        <Orders
          focusId={focusId}
          onChat={openChat}
          onChanged={refreshCounts}
          onDispute={(b) => setDisputeOf({ id: b.id, title: `Dispute for ${b.bookingNo}` })}
        />
      )}
      {tab === 'listings' && <Listings categories={categories.data} />}
      {tab === 'calendar' && <Calendar />}
      {tab === 'quotes' && <Quotes focusId={focusId} onChat={openChat} />}
      {tab === 'profile' && <ShopProfile key={v.updatedAt} vendor={v} onSaved={vendor.reload} />}

      {disputeOf && (
        <DisputePanel bookingId={disputeOf.id} title={disputeOf.title} onClose={() => setDisputeOf(null)} />
      )}
      {chat && <ChatPanel threadId={chat.id} title={chat.title} onClose={() => setChat(null)} />}
    </DashboardLayout>
  );
}
