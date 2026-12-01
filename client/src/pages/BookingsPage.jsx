import { useCallback, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Scale,
  CheckCircle,
  AlertTriangle,
  Star,
  Camera,
  XCircle,
  MessageCircle,
  FileDown,
  CreditCard,
  Phone,
} from 'lucide-react';
import { api, apiList, fileUrl } from '../services/api';
import { payOrder } from '../services/payments';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { useUi } from '../hooks/useUi';
import { dateRange, itemsTitle, rupees, shortDate, statusLabel } from '../utils/format';
import { BOOKING_STEPS, DELIVERY_PROBLEMS, NO_SHOW, SERVICE_STEPS } from '../utils/constants';
import { Empty, ErrorBanner, Loading, StatusPill, SuccessBanner } from '../components/Feedback';
import ChatPanel from '../components/ChatPanel';
import Modal from '../components/ui/Modal';
import DisputePanel from '../components/DisputePanel';
import PhotoUploader from '../components/PhotoUploader';

const REPORT_TIME = { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' };

function Timeline({ booking }) {
  const steps = booking.source === 'quote' ? SERVICE_STEPS : BOOKING_STEPS;
  const index = steps.indexOf(booking.status);
  if (index < 0) return null;
  return (
    <div className="timeline" style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
      {steps.map((step, i) => (
        <div key={step} className={i <= index ? 'done' : ''}>
          {statusLabel(step)}
        </div>
      ))}
    </div>
  );
}

function Photos({ title, urls }) {
  if (!urls?.length) return null;
  return (
    <div className="photo-strip">
      <p>
        <Camera size={14} color="var(--color-marigold-600)" /> {title}
      </p>
      <div>
        {urls.map((url) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            <img src={url} alt={title} />
          </a>
        ))}
      </div>
    </div>
  );
}

export default function BookingsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const { id: bookingParam } = useParams();
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({
    reason: 'missing_item',
    message: '',
    rating: 5,
    text: '',
  });
  const [chat, setChat] = useState(null);
  const [actionError, setActionError] = useState(null);
  const { toast, ask } = useUi();
  const [reviewed, setReviewed] = useState({});
  const [now] = useState(() => Date.now());
  const [evidence, setEvidence] = useState([]);
  const [disputeOf, setDisputeOf] = useState(null);
  const evidenceUrls = evidence.map((f) => f.url).filter(Boolean);
  const openModal = (next) => {
    setEvidence([]);
    setActionError(null);
    setModal(next);
  };

  const load = useCallback(
    () =>
      bookingParam
        ? api.get(`/bookings/${bookingParam}`).then((b) => ({ items: [b], meta: { total: 1 } }))
        : apiList('/bookings', { query: { limit: 50 } }),
    [bookingParam],
  );
  const bookings = useResource(load, { items: [], meta: {} });
  const { reload } = bookings;

  const onStatus = useCallback(() => reload(), [reload]);
  useSocketEvent('booking:status', onStatus);

  const run = async (fn, success) => {
    setActionError(null);
    try {
      await fn();
      toast(success);
      reload();
      return true;
    } catch (err) {
      setActionError(err);
      return false;
    }
  };

  const payNow = (b) =>
    run(
      () =>
        payOrder(
          {
            id: b.payment.orderId,
            amount: b.amounts.payNow || b.amounts.total,
            mode: b.payment.orderId?.startsWith('order_fake_') ? 'fake' : 'razorpay',
          },
          { user, description: `Utsav Rent ${b.bookingNo}` },
        ),
      'Payment received.',
    );

  const payBalance = (b) =>
    run(async () => {
      const { razorpayOrder } = await api.post(`/bookings/${b.id}/pay-balance`);
      await payOrder(razorpayOrder, {
        user,
        description: `Balance for ${b.bookingNo}`,
      });
    }, 'Balance paid. The vendor payout will be released after completion.');

  const cancel = async (b) => {
    const reason = await ask({
      title: `Cancel ${b.bookingNo}?`,
      message: 'Your refund follows the cancellation policy. Your deposit is always refunded in full.',
      label: 'Why are you cancelling?',
      minLength: 3,
      confirmLabel: 'Cancel booking',
      cancelLabel: 'Keep booking',
      danger: true,
    });
    if (reason === null) return;
    run(() => api.post(`/bookings/${b.id}/cancel`, { reason }), 'Booking cancelled. Any refund is on its way.');
  };

  const submitModal = async (e) => {
    e.preventDefault();
    const b = modal.booking;
    const ok =
      modal.type === 'dispute'
        ? await run(
            () =>
              api.post('/disputes', {
                bookingId: b.id,
                reason: form.reason,
                message: form.message,
                evidence: evidenceUrls,
              }),
            'Dispute raised. Our team will review it within 72 hours.',
          )
        : modal.type === 'claim'
          ? await run(
              () =>
                api.post(`/bookings/${b.id}/claim/dispute`, {
                  message: form.message,
                  evidence: evidenceUrls,
                }),
              'Claim disputed. An admin will decide using the photos.',
            )
          : await run(async () => {
              await api.post('/reviews', {
                bookingId: b.id,
                rating: Number(form.rating),
                text: form.text,
              });
              setReviewed((r) => ({ ...r, [b.id]: true }));
            }, 'Thanks for your review!');
    if (ok) setModal(null);
  };

  if (bookings.loading) return <Loading label="Loading your bookings..." />;

  return (
    <div style={{ maxWidth: '950px', margin: '0 auto' }}>
      <div className="panel-box">
        {bookingParam && (
          <Link to="/bookings" className="back-link">
            <ArrowLeft size={15} /> All bookings
          </Link>
        )}
        <h1 style={{ fontSize: '1.4rem', fontWeight: '800' }}>
          {bookingParam ? 'Booking details' : 'My Bookings & Handovers'}
        </h1>
        <p className="muted">Track escrow status, check delivery photos, raise problems in time and review vendors.</p>
      </div>

      <SuccessBanner message={location.state?.message} />
      <ErrorBanner
        error={bookings.error || (modal ? null : actionError)}
        reveal={Boolean(actionError)}
        onRetry={bookings.error ? reload : undefined}
      />

      {bookings.data.items.length === 0 && (
        <Empty title="No bookings yet">Rent something from the catalogue to see it here.</Empty>
      )}

      {bookings.data.items.map((b) => {
        const st = b.status;
        const paid = Boolean(b.payment?.paidAt);
        const balance = b.amounts.total - (b.payment?.paidAmount || 0);
        const canReport = Boolean(b.reportBy) && now < new Date(b.reportBy).getTime();
        const canNoShow = st === 'confirmed' && now > new Date(b.startDate).getTime();

        return (
          <div key={b.id} className="panel-box">
            <div className="booking-head">
              <div>
                <span className="booking-no">{b.bookingNo}</span>
                <h3>{itemsTitle(b)}</h3>
                <p className="muted">
                  {dateRange(b.startDate, b.endDate)} • {b.vendor?.businessName} • Total {rupees(b.amounts.total)}
                  {b.amounts.discount > 0 && ` (saved ${rupees(b.amounts.discount)})`}
                </p>
                {b.vendor?.phone && (
                  <p className="muted">
                    <Phone size={12} /> Vendor: {b.vendor.phone}
                  </p>
                )}
              </div>
              <StatusPill status={st} />
            </div>

            <Timeline booking={b} />
            <Photos title="Delivery photos" urls={b.handover?.deliveryPhotos} />
            <Photos title="Return photos" urls={b.handover?.returnPhotos} />

            {b.damageClaim?.status === 'pending' && (
              <div className="banner banner-warn">
                <AlertTriangle size={15} />
                <span style={{ flex: 1 }}>
                  The vendor reported damage and claims <strong>{rupees(b.damageClaim.amount)}</strong>
                  {b.protection ? ' (covered by your protection plan up to ₹5,000)' : ' from your deposit'}. Respond by{' '}
                  {new Date(b.damageClaim.respondBy).toLocaleString('en-IN')} or it is accepted automatically.
                </span>
              </div>
            )}
            {st === 'returned' && b.handover?.condition === 'good' && b.amounts.deposit > 0 && (
              <p className="good">
                Returned in good condition. Your deposit of {rupees(b.amounts.deposit)} comes back by{' '}
                {shortDate(new Date(b.handover.returnedAt).getTime() + 48 * 3600 * 1000)}.
              </p>
            )}
            {st === 'returned' && !b.handover?.condition && (
              <p className="muted">Picked up. The vendor is checking the items; your deposit follows a good check.</p>
            )}
            {st === 'completed' && b.depositRefund?.amount > 0 && (
              <p className="good">Deposit refunded: {rupees(b.depositRefund.amount)}</p>
            )}
            {canReport && (
              <p className="muted">
                Something wrong? Report it by {new Date(b.reportBy).toLocaleString('en-IN', REPORT_TIME)}.
              </p>
            )}
            {st === 'cancelled' && b.cancellation?.refundAmount > 0 && (
              <p className="good">Refund: {rupees(b.cancellation.refundAmount)}</p>
            )}

            <div className="action-row">
              {st === 'awaiting_payment' && b.payment?.orderId && (
                <button type="button" className="btn-primary" onClick={() => payNow(b)}>
                  <CreditCard size={14} /> Complete payment ({rupees(b.amounts.payNow || b.amounts.total)})
                </button>
              )}
              {b.source === 'quote' && ['confirmed', 'delivered', 'in_use'].includes(st) && balance > 0 && (
                <button type="button" className="btn-primary" onClick={() => payBalance(b)}>
                  <CreditCard size={14} /> Pay balance ({rupees(balance)})
                </button>
              )}
              {st === 'delivered' && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    run(() => api.post(`/bookings/${b.id}/confirm-delivery`), 'Thanks! Delivery confirmed.')
                  }
                >
                  <CheckCircle size={14} /> {b.source === 'quote' ? 'Confirm service done' : 'Confirm good delivery'}
                </button>
              )}
              {b.damageClaim?.status === 'pending' && (
                <>
                  <button
                    type="button"
                    className="btn-dark"
                    onClick={() =>
                      run(
                        () => api.post(`/bookings/${b.id}/claim/accept`),
                        'Claim accepted. Your remaining deposit is being refunded.',
                      )
                    }
                  >
                    Accept claim
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => openModal({ type: 'claim', booking: b })}
                  >
                    Dispute claim
                  </button>
                </>
              )}
              {['pending_vendor', 'confirmed', 'awaiting_payment'].includes(st) && (
                <button type="button" className="btn-danger-soft" onClick={() => cancel(b)}>
                  <XCircle size={14} /> Cancel under policy
                </button>
              )}
              {(canReport || canNoShow) && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setForm({
                      ...form,
                      reason: canNoShow ? 'no_show' : 'missing_item',
                      message: '',
                    });
                    openModal({ type: 'dispute', booking: b, reasons: canNoShow ? [NO_SHOW] : DELIVERY_PROBLEMS });
                  }}
                >
                  <AlertTriangle size={14} color="var(--color-marigold-600)" /> Report a problem
                </button>
              )}
              {st === 'completed' && !b.reviewed && !reviewed[b.id] && (
                <button type="button" className="btn-dark" onClick={() => openModal({ type: 'review', booking: b })}>
                  <Star size={14} /> Write review
                </button>
              )}
              {paid && (
                <a className="btn-outline" href={fileUrl(`/bookings/${b.id}/invoice`)} target="_blank" rel="noreferrer">
                  <FileDown size={14} /> GST invoice
                </a>
              )}
              {st !== 'awaiting_payment' && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setChat({ id: b.id, title: `Chat about ${b.bookingNo}` })}
                >
                  <MessageCircle size={14} /> Chat with vendor
                </button>
              )}
              {(st === 'disputed' || b.damageClaim?.status === 'disputed') && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setDisputeOf({ id: b.id, title: `Dispute for ${b.bookingNo}` })}
                >
                  <Scale size={14} /> View dispute
                </button>
              )}
            </div>
          </div>
        );
      })}

      {modal && (
        <Modal title="Booking form" onClose={() => setModal(null)} className="modal-card">
          <form onSubmit={submitModal} className="flex flex-col gap-3">
            <ErrorBanner error={actionError} reveal />
            {modal.type === 'dispute' && (
              <>
                <h3>Report a problem — {modal.booking.bookingNo}</h3>
                <select
                  aria-label="What went wrong?"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                >
                  {modal.reasons.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe what happened"
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
              </>
            )}
            {modal.type === 'claim' && (
              <>
                <h3>Dispute the damage claim</h3>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  placeholder="Why is the claim wrong? An admin will compare the delivery and return photos."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
              </>
            )}
            {modal.type === 'review' && (
              <>
                <h3>Review {modal.booking.vendor?.businessName}</h3>
                <select
                  aria-label="Rating"
                  value={form.rating}
                  onChange={(e) => setForm({ ...form, rating: e.target.value })}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {'★'.repeat(n)} ({n})
                    </option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  placeholder="Punctuality, cleanliness, setup..."
                  value={form.text}
                  onChange={(e) => setForm({ ...form, text: e.target.value })}
                />
              </>
            )}
            {modal.type !== 'review' && (
              <PhotoUploader purpose="dispute" value={evidence} onChange={setEvidence} max={10} label="Add photos" />
            )}
            <div className="modal-actions">
              <button type="button" className="btn-outline" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Submit
              </button>
            </div>
          </form>
        </Modal>
      )}

      {disputeOf && (
        <DisputePanel bookingId={disputeOf.id} title={disputeOf.title} onClose={() => setDisputeOf(null)} />
      )}
      {chat && <ChatPanel threadId={chat.id} title={chat.title} onClose={() => setChat(null)} />}
    </div>
  );
}
