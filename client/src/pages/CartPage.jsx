import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, ArrowLeft, CheckCircle } from 'lucide-react';

export default function CartPage({ cart = [], setCart, onConfirmBooking }) {
  const [days, setDays] = useState(2);
  const [customerName, setCustomerName] = useState('Aarav Sharma');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const removeItem = (id) => {
    setCart(cart.filter((item) => item.id !== id));
  };

  const rentTotal = cart.reduce((sum, item) => sum + item.pricePerDay * item.qty * days, 0);
  const depositTotal = cart.reduce((sum, item) => sum + item.depositPerUnit * item.qty, 0);
  const deliveryFee = cart.length > 0 ? 350 : 0;
  const grandTotal = rentTotal + depositTotal + deliveryFee;

  const handleCheckout = (e) => {
    e.preventDefault();
    if (cart.length === 0) return;

    const order = {
      id: `b_${Date.now()}`,
      bookingNo: `UR-2026-000${Math.floor(100 + Math.random() * 900)}`,
      customerName,
      title: cart.map((c) => `${c.title} (x${c.qty})`).join(', '),
      dates: `${days} Days Rental`,
      total: grandTotal,
      status: 'CONFIRMED',
    };

    if (onConfirmBooking) onConfirmBooking(order);
    setConfirmedOrder(order);
    setCart([]);
  };

  if (confirmedOrder) {
    return (
      <div className="panel-box" style={{ maxWidth: '520px', margin: '2rem auto', textAlign: 'center', padding: '2rem' }}>
        <CheckCircle size={48} color="#16a34a" style={{ margin: '0 auto 0.75rem' }} />
        <h2 style={{ fontSize: '1.5rem', fontWeight: '800', marginBottom: '0.5rem' }}>Booking Confirmed!</h2>
        <p style={{ color: '#475569', fontSize: '0.9rem', marginBottom: '1rem' }}>
          Booking ID: <strong>{confirmedOrder.bookingNo}</strong> • Total Paid: <strong>₹{confirmedOrder.total}</strong>
        </p>
        <Link to="/" className="btn-primary" style={{ textDecoration: 'none' }}>
          Back to Catalog
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#475569', textDecoration: 'none', fontSize: '0.875rem', marginBottom: '1rem' }}>
        <ArrowLeft size={16} /> Continue Browsing
      </Link>

      <h1 style={{ fontSize: '1.5rem', fontWeight: '800', marginBottom: '1rem' }}>Your Rental Cart</h1>

      {cart.length === 0 ? (
        <div className="panel-box" style={{ textAlign: 'center', padding: '2.5rem' }}>
          <p style={{ color: '#64748b', marginBottom: '1rem' }}>Your cart is currently empty.</p>
          <Link to="/" className="btn-primary" style={{ textDecoration: 'none' }}>
            Explore Rentals
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          <div className="panel-box">
            {cart.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.75rem 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <div>
                  <h3 style={{ fontWeight: '700', fontSize: '0.95rem' }}>{item.title}</h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    ₹{item.pricePerDay}/day × {item.qty} unit(s) • Deposit: ₹{item.depositPerUnit * item.qty}
                  </p>
                </div>
                <button type="button" onClick={() => removeItem(item.id)} className="btn-danger">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCheckout} className="panel-box">
            <h3 style={{ fontWeight: '700', marginBottom: '0.75rem' }}>Checkout Summary</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Customer Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Rental Duration (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="15"
                  className="form-input"
                  value={days}
                  onChange={(e) => setDays(Math.max(1, Number(e.target.value)))}
                />
              </div>
            </div>

            <div style={{ fontSize: '0.875rem', color: '#475569', display: 'grid', gap: '0.4rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Rental Charges ({days} days):</span>
                <span>₹{rentTotal}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Refundable Security Deposit:</span>
                <span>₹{depositTotal}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Delivery & Pickup (Jaipur):</span>
                <span>₹{deliveryFee}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: '1.05rem', color: '#0f172a', marginTop: '0.5rem' }}>
                <span>Total Payable:</span>
                <span>₹{grandTotal}</span>
              </div>
            </div>

            <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '1rem' }}>
              Confirm & Book Now
            </button>
          </form>
        </div>
      )}
    </div>
  );
}