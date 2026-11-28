import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Send, CheckCircle, RefreshCw, MessageCircle, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { payOrder } from '../services/payments';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { daysFromToday, rupees, shortDate, toPaise } from '../utils/format';
import { Empty, ErrorBanner, Loading, StatusPill, SuccessBanner } from '../components/Feedback';
import AddressSearch from '../components/AddressSearch';
import ChatPanel from '../components/ChatPanel';

const MAX_COUNTERS = 3;
const EMPTY = {
  eventType: '',
  eventDate: '',
  guests: 80,
  budgetMin: '',
  budgetMax: '',
  details: '',
  address: '',
  location: null,
};

function QuoteCard({ quote, requirement, onChanged, onChat, setError, setMessage }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [counter, setCounter] = useState('');
  const [payment, setPayment] = useState('advance');
  const last = quote.rounds[quote.rounds.length - 1];
  const countersUsed = quote.rounds.length - 1;
  const open = ['sent', 'countered'].includes(quote.status) && requirement.status === 'open';
  const myTurn = open && last.by === 'vendor';

  const act = async (fn, success) => {
    setError(null);
    try {
      await fn();
      setMessage(success);
      onChanged();
    } catch (err) {
      setError(err);
    }
  };

  const accept = () =>
    act(async () => {
      const { booking, razorpayOrder } = await api.post(`/quotes/${quote.id}/accept`, { payment });
      try {
        await payOrder(razorpayOrder, {
          user,
          description: `Utsav Rent ${booking.bookingNo}`,
        });
        navigate('/bookings', {
          state: {
            message: `Paid. ${booking.bookingNo} is confirmed with ${quote.vendorId.businessName}.`,
          },
        });
      } catch (err) {
        navigate('/bookings', {
          state: {
            message: `${err.message}. Finish paying for ${booking.bookingNo} from My Bookings.`,
          },
        });
      }
    }, 'Quote accepted.');

  return (
    <div className="quote-card">
      <div>
        <p style={{ fontWeight: 700 }}>
          {quote.vendorId?.businessName} {quote.vendorId?.ratingAvg ? `(${quote.vendorId.ratingAvg}★)` : ''} —{' '}
          <span className="accent">{rupees(last.amount)}</span> <StatusPill status={quote.status} />
        </p>
        <ul className="rounds">
          {quote.rounds.map((r, i) => (
            <li key={`${r.at}-${i}`}>
              <strong>{r.by === 'vendor' ? 'Vendor' : 'You'}:</strong> {rupees(r.amount)}{' '}
              {r.message ? `— ${r.message}` : ''}
            </li>
          ))}
        </ul>
        <small className="muted">
          {countersUsed}/{MAX_COUNTERS} counter-offers used
        </small>
      </div>

      <div className="quote-actions">
        {myTurn && countersUsed < MAX_COUNTERS && (
          <div className="inline-form">
            <input
              type="number"
              min={1}
              placeholder="Counter ₹"
              value={counter}
              onChange={(e) => setCounter(e.target.value)}
            />
            <button
              type="button"
              className="btn-outline"
              disabled={!counter}
              onClick={() =>
                act(
                  () =>
                    api.post(`/quotes/${quote.id}/counter`, {
                      amount: toPaise(counter),
                    }),
                  'Counter-offer sent.',
                ).then(() => setCounter(''))
              }
            >
              <RefreshCw size={12} /> Counter
            </button>
          </div>
        )}
        {myTurn && (
          <div className="inline-form">
            <select value={payment} onChange={(e) => setPayment(e.target.value)} aria-label="Payment option">
              <option value="advance">Pay 30% advance now</option>
              <option value="full">Pay in full now</option>
            </select>
            <button type="button" className="btn-primary" onClick={accept}>
              <CheckCircle size={14} /> Accept and pay
            </button>
            <button
              type="button"
              className="btn-danger-soft"
              onClick={() => act(() => api.post(`/quotes/${quote.id}/reject`), 'Quote declined.')}
            >
              <XCircle size={14} /> Decline
            </button>
          </div>
        )}
        {open && !myTurn && <small className="muted">Waiting for the vendor to respond to your counter.</small>}
        <button type="button" className="btn-outline" onClick={() => onChat(quote)}>
          <MessageCircle size={14} /> Chat
        </button>
      </div>
    </div>
  );
}

export default function QuotesPage() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  const [chat, setChat] = useState(null);

  const load = useCallback(() => api.get('/requirements/mine'), []);
  const requirements = useResource(load, []);
  const { reload } = requirements;
  const onQuote = useCallback(() => reload(), [reload]);
  useSocketEvent('quote:new', onQuote);
  useSocketEvent('quote:updated', onQuote);

  const post = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.location) {
      setError('Search and pick the venue area so nearby vendors can be notified.');
      return;
    }
    try {
      const { notifiedVendors } = await api.post('/requirements', {
        eventType: form.eventType,
        eventDate: form.eventDate,
        guests: Number(form.guests) || undefined,
        budgetMin: form.budgetMin ? toPaise(form.budgetMin) : undefined,
        budgetMax: form.budgetMax ? toPaise(form.budgetMax) : undefined,
        details: form.details,
        address: form.address,
        location: form.location,
      });
      setMessage(
        `Requirement posted. ${notifiedVendors} nearby vendor${notifiedVendors === 1 ? ' was' : 's were'} notified.`,
      );
      setForm(EMPTY);
      reload();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="stack" style={{ maxWidth: '960px', margin: '0 auto' }}>
      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h1 className="panel-title big">
          <FileText size={20} color="#d97706" /> Custom Event Quotes
        </h1>
        <p className="muted">
          Post a catering, tent or multi-item requirement and negotiate with verified Jaipur vendors (up to 3
          counter-offers).
        </p>
      </div>

      <SuccessBanner message={message} />
      <ErrorBanner error={error || requirements.error} onRetry={requirements.error ? reload : undefined} />

      <form onSubmit={post} className="panel-box form-grid" style={{ marginBottom: 0 }}>
        <label>
          Event
          <input
            required
            minLength={2}
            placeholder="e.g. College fest sound and stage"
            value={form.eventType}
            onChange={(e) => setForm({ ...form, eventType: e.target.value })}
          />
        </label>
        <label>
          Date
          <input
            required
            type="date"
            min={daysFromToday(1)}
            value={form.eventDate}
            onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
          />
        </label>
        <label>
          Guests
          <input
            type="number"
            min={1}
            value={form.guests}
            onChange={(e) => setForm({ ...form, guests: e.target.value })}
          />
        </label>
        <label>
          Budget from (₹)
          <input
            type="number"
            min={0}
            value={form.budgetMin}
            onChange={(e) => setForm({ ...form, budgetMin: e.target.value })}
          />
        </label>
        <label>
          Budget up to (₹)
          <input
            type="number"
            min={0}
            value={form.budgetMax}
            onChange={(e) => setForm({ ...form, budgetMax: e.target.value })}
          />
        </label>
        <label className="span-2">
          Details
          <input
            placeholder="Items, menu, setup notes..."
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
          />
        </label>
        <div className="span-2">
          <AddressSearch
            onPick={(r) =>
              setForm({
                ...form,
                location: { lat: r.lat, lng: r.lng },
                address: r.label.split(',').slice(0, 3).join(','),
              })
            }
          />
          {form.location && <small className="good">Venue set: {form.address}</small>}
        </div>
        <button type="submit" className="btn-primary span-2" style={{ justifyContent: 'center' }}>
          <Send size={14} /> Broadcast requirement
        </button>
      </form>

      {requirements.loading ? (
        <Loading label="Loading your requirements..." />
      ) : requirements.data.length === 0 ? (
        <Empty title="No requirements yet">Post one above and nearby vendors will send quotes.</Empty>
      ) : (
        requirements.data.map((req) => (
          <div key={req.id} className="panel-box" style={{ marginBottom: 0 }}>
            <div className="booking-head">
              <div>
                <span className="accent small">
                  {req.address} • {shortDate(req.eventDate)} • {req.guests} guests
                </span>
                <h3>{req.eventType}</h3>
                <p className="muted">{req.details}</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <StatusPill status={req.status} />
                {req.budgetMax > 0 && (
                  <p className="muted">
                    Budget {rupees(req.budgetMin)} – {rupees(req.budgetMax)}
                  </p>
                )}
              </div>
            </div>
            {req.quotes.length === 0 ? (
              <p className="muted">Waiting for quotes from nearby vendors...</p>
            ) : (
              req.quotes.map((q) => (
                <QuoteCard
                  key={q.id}
                  quote={q}
                  requirement={req}
                  onChanged={reload}
                  onChat={(quote) =>
                    setChat({
                      id: quote.id,
                      title: `Chat with ${quote.vendorId?.businessName}`,
                    })
                  }
                  setError={setError}
                  setMessage={setMessage}
                />
              ))
            )}
          </div>
        ))
      )}

      {chat && <ChatPanel threadId={chat.id} title={chat.title} onClose={() => setChat(null)} />}
    </div>
  );
}
