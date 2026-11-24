import React, { useState, useEffect } from 'react';
import { CheckCircle, AlertTriangle, Star, Camera, XCircle } from 'lucide-react';
import { apiFetch } from '../services/api';

const STATUS_STEPS = [
  'awaiting_payment',
  'pending_vendor',
  'confirmed',
  'delivered',
  'returned',
  'completed',
];

export default function BookingsPage({ bookings, setBookings }) {
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [activeModal, setActiveModal] = useState(null); // 'dispute' | 'review'
  const [disputeReason, setDisputeReason] = useState('damage');
  const [disputeNote, setDisputeNote] = useState('');
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  useEffect(() => {
    const fetchMyBookings = async () => {
      try {
        const data = await apiFetch('/bookings/my');
        const list = Array.isArray(data) ? data : data.bookings || [];
        if (list.length > 0) {
          setBookings(
            list.map((b) => ({
              ...b,
              id: b._id || b.id,
              title: b.title || b.items?.map((i) => i.title).join(', ') || 'Event Rental Order',
              dates: b.dates || (b.startDate && b.endDate ? `${b.startDate.slice(0, 10)} to ${b.endDate.slice(0, 10)}` : 'Upcoming'),
              total: b.totalAmount ?? b.total ?? 0,
            }))
          );
        }
      } catch {
        // Keep current bookings state if backend has none yet
      }
    };

    fetchMyBookings();
  }, [setBookings]);

  const confirmDelivery = async (id) => {
    try {
      await apiFetch(`/bookings/${id}/confirm-delivery`, { method: 'PATCH' });
    } catch {
      // Fallback to optimistic UI update
    }
    setBookings(
      bookings.map((b) =>
        b.id === id ? { ...b, status: 'delivered', customerConfirmed: true } : b
      )
    );
  };

  const cancelBooking = async (id) => {
    try {
      await apiFetch(`/bookings/${id}/cancel`, { method: 'PATCH' });
    } catch {
      // Fallback to optimistic UI update
    }
    setBookings(
      bookings.map((b) => (b.id === id ? { ...b, status: 'cancelled' } : b))
    );
  };

  const handleDisputeSubmit = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/bookings/${selectedBooking.id}/dispute`, {
        method: 'POST',
        body: JSON.stringify({ reason: disputeReason, note: disputeNote }),
      });
    } catch {
      // Fallback to optimistic UI update
    }
    setBookings(
      bookings.map((b) =>
        b.id === selectedBooking.id
          ? { ...b, status: 'disputed', disputeReason, disputeNote }
          : b
      )
    );
    setActiveModal(null);
    setDisputeNote('');
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/bookings/${selectedBooking.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: reviewText }),
      });
    } catch {
      // Fallback to optimistic UI update
    }
    setBookings(
      bookings.map((b) =>
        b.id === selectedBooking.id ? { ...b, reviewed: true, rating, reviewText } : b
      )
    );
    setActiveModal(null);
    setReviewText('');
  };

  return (
    <div style={{ maxWidth: '950px', margin: '0 auto' }}>
      <div className="panel-box">
        <h1 style={{ fontSize: '1.4rem', fontWeight: '800' }}>My Bookings & Handovers</h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
          Track escrow status, verify delivery photos, raise disputes within 48h, and review vendors.
        </p>
      </div>

      {bookings.map((b) => {
        const normalizedStatus = (b.status || 'confirmed').toLowerCase();
        const currentStepIdx = STATUS_STEPS.indexOf(normalizedStatus);

        return (
          <div key={b.id} className="panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: '700', background: '#fef3c7', color: '#92400e', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' }}>
                  {b.bookingNo}
                </span>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '700', marginTop: '0.35rem' }}>{b.title}</h3>
                <p style={{ fontSize: '0.78rem', color: '#64748b' }}>Dates: {b.dates} • Total Paid: <strong>₹{b.total}</strong></p>
              </div>
              <span
                style={{
                  height: 'fit-content',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  background: normalizedStatus === 'disputed' || normalizedStatus === 'cancelled' ? '#fee2e2' : '#dcfce7',
                  color: normalizedStatus === 'disputed' || normalizedStatus === 'cancelled' ? '#991b1b' : '#166534',
                }}
              >
                {normalizedStatus.replace('_', ' ')}
              </span>
            </div>

            {normalizedStatus !== 'cancelled' && normalizedStatus !== 'disputed' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.35rem', marginBottom: '1rem' }}>
                {STATUS_STEPS.map((step, idx) => (
                  <div
                    key={step}
                    style={{
                      textAlign: 'center',
                      padding: '0.4rem 0.2rem',
                      borderRadius: '0.35rem',
                      fontSize: '0.68rem',
                      fontWeight: '700',
                      textTransform: 'capitalize',
                      background: idx <= currentStepIdx ? '#f59e0b' : '#f1f5f9',
                      color: idx <= currentStepIdx ? '#0f172a' : '#94a3b8',
                    }}
                  >
                    {step.replace('_', ' ')}
                  </div>
                ))}
              </div>
            )}

            <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
              <p style={{ fontSize: '0.78rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.5rem' }}>
                <Camera size={14} color="#d97706" /> Vendor Handover Photos
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <img
                  src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=200&q=80"
                  alt="Delivery proof"
                  style={{ width: '64px', height: '64px', borderRadius: '0.35rem', objectFit: 'cover', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {normalizedStatus === 'delivered' && !b.customerConfirmed && (
                <button type="button" onClick={() => confirmDelivery(b.id)} className="btn-primary" style={{ fontSize: '0.78rem' }}>
                  <CheckCircle size={14} /> Confirm Good Delivery
                </button>
              )}

              {(normalizedStatus === 'pending_vendor' || normalizedStatus === 'confirmed') && (
                <button
                  type="button"
                  onClick={() => cancelBooking(b.id)}
                  style={{ background: '#fee2e2', color: '#991b1b', border: 'none', padding: '0.45rem 0.85rem', borderRadius: '0.4rem', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <XCircle size={14} /> Cancel Under Policy
                </button>
              )}

              {normalizedStatus !== 'cancelled' && normalizedStatus !== 'disputed' && (
                <button
                  type="button"
                  onClick={() => { setSelectedBooking(b); setActiveModal('dispute'); }}
                  style={{ background: '#fff', border: '1px solid #cbd5e1', color: '#334155', padding: '0.45rem 0.85rem', borderRadius: '0.4rem', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <AlertTriangle size={14} color="#d97706" /> Raise Dispute (48h)
                </button>
              )}

              {!b.reviewed && normalizedStatus !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => { setSelectedBooking(b); setActiveModal('review'); }}
                  className="btn-dark"
                  style={{ fontSize: '0.78rem', padding: '0.45rem 0.85rem' }}
                >
                  <Star size={14} /> Write Review
                </button>
              )}
            </div>
          </div>
        );
      })}

      {activeModal && selectedBooking && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 100 }}>
          <div className="panel-box" style={{ maxWidth: '450px', width: '100%', margin: 0 }}>
            {activeModal === 'dispute' ? (
              <form onSubmit={handleDisputeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>Raise Dispute — {selectedBooking.bookingNo}</h3>
                <select value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
                  <option value="damage">Damaged / Defective Item Delivered</option>
                  <option value="missing_item">Missing Items from Kit</option>
                  <option value="no_show">Vendor Late / No Show</option>
                  <option value="quality">Service Quality Issue</option>
                </select>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe the issue and photo evidence..."
                  value={disputeNote}
                  onChange={(e) => setDisputeNote(e.target.value)}
                  style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setActiveModal(null)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                  <button type="submit" className="btn-primary">Submit Dispute</button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleReviewSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>Review {selectedBooking.title}</h3>
                <select value={rating} onChange={(e) => setRating(Number(e.target.value))} style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
                  <option value={5}>★★★★★ (5 - Excellent)</option>
                  <option value={4}>★★★★☆ (4 - Good)</option>
                  <option value={3}>★★★☆☆ (3 - Average)</option>
                  <option value={2}>★★☆☆☆ (2 - Poor)</option>
                </select>
                <textarea
                  required
                  rows={3}
                  placeholder="Share feedback on punctuality, cleanliness, and setup..."
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setActiveModal(null)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                  <button type="submit" className="btn-primary">Post Review</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}