import React, { useState, useEffect } from 'react';
import { FileText, Send, CheckCircle, RefreshCw } from 'lucide-react';
import { apiFetch } from '../services/api';

export default function QuotesPage() {
  const [requirements, setRequirements] = useState([
    {
      id: 'req_1',
      eventType: 'Mehendi & Sangeet Lawn Setup',
      date: '2026-12-27',
      guests: 120,
      area: 'Vaishali Nagar, Jaipur',
      budget: 18000,
      notes: 'Need floral stage backdrop, 100 banquet chairs with gold covers, and warm fairy lights.',
      status: 'open',
      bids: [
        { id: 'bid_1', vendor: 'Royal Decorators Jaipur', amount: 16500, note: 'Includes delivery, setup & next-day pickup', round: 1, accepted: false },
        { id: 'bid_2', vendor: 'Shree Ram Tent House', amount: 17200, note: 'Includes waterproof side curtains free', round: 1, accepted: false },
      ],
    },
  ]);

  const [form, setForm] = useState({
    eventType: '',
    date: '2026-12-28',
    guests: 80,
    area: 'Malviya Nagar, Jaipur',
    budget: '',
    notes: '',
  });
  const [counterValues, setCounterValues] = useState({});

  useEffect(() => {
    const loadQuotes = async () => {
      try {
        const data = await apiFetch('/quotes');
        const list = Array.isArray(data) ? data : data.quotes || [];
        if (list.length > 0) {
          setRequirements(list.map((q) => ({ ...q, id: q._id || q.id, bids: q.bids || [] })));
        }
      } catch {
        // Keep initial example quote thread if none in DB yet
      }
    };

    loadQuotes();
  }, []);

  const handleCreateRequirement = async (e) => {
    e.preventDefault();
    const payload = {
      eventType: form.eventType,
      date: form.date,
      guests: Number(form.guests),
      area: form.area,
      budget: Number(form.budget),
      notes: form.notes,
    };

    let createdId = `req_${Date.now()}`;
    try {
      const data = await apiFetch('/quotes', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      createdId = data.quote?._id || data._id || createdId;
    } catch {
      // Fallback
    }

    setRequirements([{ id: createdId, ...payload, status: 'open', bids: [] }, ...requirements]);
    setForm({ eventType: '', date: '2026-12-28', guests: 80, area: 'Malviya Nagar, Jaipur', budget: '', notes: '' });
  };

  const handleCounterOffer = async (reqId, bidId) => {
    const counterAmt = Number(counterValues[bidId]);
    if (!counterAmt) return;

    try {
      await apiFetch(`/quotes/${reqId}/counter`, {
        method: 'POST',
        body: JSON.stringify({ bidId, amount: counterAmt }),
      });
    } catch {
      // Fallback
    }

    setRequirements(
      requirements.map((req) =>
        req.id === reqId
          ? {
              ...req,
              bids: req.bids.map((b) =>
                b.id === bidId ? { ...b, amount: counterAmt, round: Math.min(3, (b.round || 1) + 1), note: `Counter-offered ₹${counterAmt}` } : b
              ),
            }
          : req
      )
    );
    setCounterValues({ ...counterValues, [bidId]: '' });
  };

  const handleAcceptBid = async (reqId, bidId) => {
    try {
      await apiFetch(`/quotes/${reqId}/accept`, {
        method: 'POST',
        body: JSON.stringify({ bidId }),
      });
    } catch {
      // Fallback
    }

    setRequirements(
      requirements.map((req) =>
        req.id === reqId
          ? {
              ...req,
              status: 'accepted',
              bids: req.bids.map((b) => (b.id === bidId ? { ...b, accepted: true } : b)),
            }
          : req
      )
    );
  };

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h1 style={{ fontSize: '1.35rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <FileText size={20} color="#d97706" /> Custom Event Quotes & Bulk Packages
        </h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
          Post catering, tenting, or multi-item event requirements and negotiate quotes with verified Jaipur vendors (up to 3 rounds).
        </p>
      </div>

      {/* Post New Requirement Form */}
      <form onSubmit={handleCreateRequirement} className="panel-box" style={{ marginBottom: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', fontSize: '0.82rem' }}>
        <input
          required
          placeholder="Event Title (e.g. College Fest Sound & Stage)"
          value={form.eventType}
          onChange={(e) => setForm({ ...form, eventType: e.target.value })}
          style={inputStyle}
        />
        <input
          required
          type="date"
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
          style={inputStyle}
        />
        <input
          required
          type="number"
          placeholder="Guest Count"
          value={form.guests}
          onChange={(e) => setForm({ ...form, guests: e.target.value })}
          style={inputStyle}
        />
        <input
          required
          placeholder="Venue Area in Jaipur"
          value={form.area}
          onChange={(e) => setForm({ ...form, area: e.target.value })}
          style={inputStyle}
        />
        <input
          required
          type="number"
          placeholder="Target Budget (₹)"
          value={form.budget}
          onChange={(e) => setForm({ ...form, budget: e.target.value })}
          style={inputStyle}
        />
        <input
          placeholder="Specific items, catering menu, or setup notes..."
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          style={inputStyle}
        />
        <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }}>
          <Send size={14} /> Broadcast Requirement
        </button>
      </form>

      {/* Active Quote Threads */}
      {requirements.map((req) => (
        <div key={req.id} className="panel-box" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '0.85rem' }}>
            <div>
              <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#d97706' }}>
                {req.area} • {req.date} • {req.guests} Guests
              </span>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '800' }}>{req.eventType}</h3>
              <p style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>{req.notes}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: '700', background: '#fef3c7', color: '#92400e', padding: '0.25rem 0.6rem', borderRadius: '0.35rem' }}>
                Target Budget: ₹{req.budget}
              </span>
            </div>
          </div>

          {req.bids.length === 0 ? (
            <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Awaiting vendor quotes from nearby Jaipur partners...</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {req.bids.map((bid) => (
                <div key={bid.id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.8rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                  <div>
                    <p style={{ fontWeight: '700', fontSize: '0.9rem' }}>
                      {bid.vendor} — <span style={{ color: '#d97706' }}>₹{bid.amount}</span>{' '}
                      <span style={{ fontSize: '0.7rem', color: '#64748b' }}>(Round {bid.round}/3)</span>
                    </p>
                    <p style={{ fontSize: '0.78rem', color: '#64748b' }}>{bid.note}</p>
                  </div>

                  {bid.accepted ? (
                    <span style={{ color: '#16a34a', fontWeight: '700', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <CheckCircle size={15} /> Quote Accepted
                    </span>
                  ) : (
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {bid.round < 3 && (
                        <>
                          <input
                            type="number"
                            placeholder="Counter ₹"
                            value={counterValues[bid.id] || ''}
                            onChange={(e) => setCounterValues({ ...counterValues, [bid.id]: e.target.value })}
                            style={{ width: '95px', padding: '0.35rem 0.5rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleCounterOffer(req.id, bid.id)}
                            style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '0.35rem 0.65rem', borderRadius: '0.35rem', fontSize: '0.75rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                          >
                            <RefreshCw size={12} /> Counter
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAcceptBid(req.id, bid.id)}
                        className="btn-primary"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}
                      >
                        Accept Quote
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const inputStyle = {
  padding: '0.5rem 0.65rem',
  borderRadius: '0.4rem',
  border: '1px solid #cbd5e1',
  fontSize: '0.8rem',
};