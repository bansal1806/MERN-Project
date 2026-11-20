import React, { useState } from 'react';
import { FileText, Send, Check, MessageSquare } from 'lucide-react';

export default function QuotesPage() {
  const [requirements, setRequirements] = useState([
    {
      id: 'req_1',
      eventType: 'College Fest Stage + Sound',
      eventDate: '2026-12-28',
      guests: 300,
      budget: '₹15,000 - ₹20,000',
      details: 'Need 40 PAR LED lights, 2 JBL bass tops, and 16x12 ft stage backdrop with GST invoice.',
      quotes: [
        { id: 'q_101', vendorName: 'PinkCity Sound & Lights', amount: 18500, rounds: 1, status: 'sent', message: 'Includes operator, cabling, and delivery to Malviya Nagar.' },
        { id: 'q_102', vendorName: 'Jaipur Event Pro', amount: 17200, rounds: 1, status: 'sent', message: 'Complete setup 3 hours prior to event.' },
      ],
    },
  ]);

  const [form, setForm] = useState({ eventType: '', eventDate: '', guests: '', budget: '', details: '' });
  const [counterPrice, setCounterPrice] = useState({});

  const postRequirement = (e) => {
    e.preventDefault();
    setRequirements([
      {
        id: `req_${Date.now()}`,
        ...form,
        quotes: [],
      },
      ...requirements,
    ]);
    setForm({ eventType: '', eventDate: '', guests: '', budget: '', details: '' });
  };

  const handleCounter = (reqId, quoteId) => {
    const newAmt = Number(counterPrice[quoteId]);
    if (!newAmt) return;
    setRequirements(
      requirements.map((req) =>
        req.id === reqId
          ? {
              ...req,
              quotes: req.quotes.map((q) =>
                q.id === quoteId
                  ? { ...q, amount: newAmt, rounds: Math.min(3, q.rounds + 1), status: 'countered' }
                  : q
              ),
            }
          : req
      )
    );
  };

  const acceptQuote = (reqId, quoteId) => {
    setRequirements(
      requirements.map((req) =>
        req.id === reqId
          ? {
              ...req,
              quotes: req.quotes.map((q) => (q.id === quoteId ? { ...q, status: 'accepted' } : q)),
            }
          : req
      )
    );
  };

  return (
    <div style={{ maxWidth: '950px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
      {/* Left: Post Custom Requirement */}
      <div className="panel-box" style={{ height: 'fit-content' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: '800', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <FileText size={18} color="#d97706" /> Post Custom Requirement
        </h2>
        <p style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '1rem' }}>
          Need catering, tents, or bulk organiser gear? Receive quotes from verified Jaipur vendors.
        </p>

        <form onSubmit={postRequirement} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.82rem' }}>
          <input
            required
            placeholder="Event Type (e.g., Diwali Home Setup, College Fest)"
            value={form.eventType}
            onChange={(e) => setForm({ ...form, eventType: e.target.value })}
            style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <input
              required
              type="date"
              value={form.eventDate}
              onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
            />
            <input
              required
              type="number"
              placeholder="Guests (e.g., 100)"
              value={form.guests}
              onChange={(e) => setForm({ ...form, guests: e.target.value })}
              style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
            />
          </div>
          <input
            required
            placeholder="Target Budget (e.g., ₹10,000 - ₹15,000)"
            value={form.budget}
            onChange={(e) => setForm({ ...form, budget: e.target.value })}
            style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
          />
          <textarea
            required
            rows={3}
            placeholder="Describe items, venue area in Jaipur, GST invoice need..."
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
            style={{ padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
          />
          <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }}>
            <Send size={15} /> Broadcast Requirement
          </button>
        </form>
      </div>

      {/* Right: Posted Requirements & Vendor Quotes */}
      <div>
        {requirements.map((req) => (
          <div key={req.id} className="panel-box">
            <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '0.65rem', marginBottom: '0.85rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: '700', color: '#d97706', textTransform: 'uppercase' }}>
                {req.eventDate} • {req.guests} Guests • Budget: {req.budget}
              </span>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginTop: '0.2rem' }}>{req.eventType}</h3>
              <p style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.25rem' }}>{req.details}</p>
            </div>

            <h4 style={{ fontSize: '0.85rem', fontWeight: '700', marginBottom: '0.6rem' }}>
              Vendor Quotes ({req.quotes.length})
            </h4>

            {req.quotes.length === 0 ? (
              <p style={{ fontSize: '0.78rem', color: '#64748b' }}>Awaiting quotes from nearby vendors...</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {req.quotes.map((q) => (
                  <div key={q.id} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '0.5rem', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700' }}>
                      <span>{q.vendorName}</span>
                      <span style={{ fontSize: '0.95rem', color: '#0f172a' }}>₹{q.amount}</span>
                    </div>
                    <p style={{ color: '#475569', margin: '0.3rem 0 0.6rem' }}>{q.message}</p>

                    {q.status === 'accepted' ? (
                      <span style={{ color: '#166534', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Check size={14} /> Quote Accepted (Booking Created)
                      </span>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                        {q.rounds < 3 && (
                          <>
                            <input
                              type="number"
                              placeholder="Counter ₹"
                              value={counterPrice[q.id] || ''}
                              onChange={(e) => setCounterPrice({ ...counterPrice, [q.id]: e.target.value })}
                              style={{ width: '95px', padding: '0.35rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
                            />
                            <button
                              type="button"
                              onClick={() => handleCounter(req.id, q.id)}
                              style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '0.35rem 0.65rem', borderRadius: '0.35rem', fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer' }}
                            >
                              Counter ({q.rounds}/3)
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => acceptQuote(req.id, q.id)}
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
    </div>
  );
}