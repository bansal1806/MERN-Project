import React, { useState } from 'react';
import { Shield, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function CartPage({ cart, setCart }) {
  const [includeProtection, setIncludeProtection] = useState(true);

  const cartRent = cart.reduce((acc, item) => acc + (item.pricePerDay * (item.days || 2) * item.qty), 0);
  const cartDeposit = cart.reduce((acc, item) => acc + (item.depositPerUnit * item.qty), 0);
  const deliveryFee = cart.length > 0 ? 350 : 0;
  const setupFee = cart.length > 0 ? 500 : 0;
  const protectionFee = includeProtection ? Math.max(99, Math.round(cartRent * 0.05)) : 0;
  const convenienceFee = cart.length > 0 ? Math.min(199, Math.max(29, Math.round(cartRent * 0.02))) : 0;
  const grandTotal = cartRent + cartDeposit + deliveryFee + setupFee + protectionFee + convenienceFee;

  if (cart.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem 0' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '1rem' }}>Your cart is empty</h2>
        <Link to="/" className="btn-primary" style={{ display: 'inline-flex', textDecoration: 'none' }}>
          Browse Rentals
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '1.5rem' }}>Your Booking Cart</h1>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {cart.map(item => (
            <div key={item.id} style={{ background: '#fff', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0', display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <img src={item.image} alt={item.title} style={{ width: '80px', height: '80px', borderRadius: '0.5rem', objectFit: 'cover' }} />
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '0.875rem', fontWeight: '700' }}>{item.title}</h3>
                <p style={{ fontSize: '0.75rem', color: '#64748b' }}>₹{item.pricePerDay}/day • Deposit: ₹{item.depositPerUnit}</p>
                <span style={{ fontSize: '0.75rem', color: '#475569' }}>Qty: {item.qty}</span>
              </div>
              <button onClick={() => setCart(cart.filter(c => c.id !== item.id))} style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer' }}>
                Remove
              </button>
            </div>
          ))}

          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '0.75rem', padding: '1rem', display: 'flex', gap: '0.75rem' }}>
            <Shield size={20} color="#d97706" style={{ shrink: 0 }} />
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '700', fontSize: '0.875rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeProtection} onChange={(e) => setIncludeProtection(e.target.checked)} />
                Add Damage Protection Cover (₹{Math.max(99, Math.round(cartRent * 0.05))})
              </label>
              <p style={{ fontSize: '0.75rem', color: '#475569', marginTop: '0.25rem' }}>Covers accidental damages up to ₹5,000 per booking.</p>
            </div>
          </div>
        </div>

        <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0', height: 'fit-content' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: '700', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem', marginBottom: '1rem' }}>Price Breakdown</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.75rem', color: '#475569' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rental Charges</span><span>₹{cartRent}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Security Deposit (Refundable)</span><span>₹{cartDeposit}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Delivery Fee</span><span>₹{deliveryFee}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Setup Fee</span><span>₹{setupFee}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Protection Fee</span><span>₹{protectionFee}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Convenience Fee</span><span>₹{convenienceFee}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', color: '#0f172a', fontSize: '0.875rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
              <span>Total Payable</span><span>₹{grandTotal}</span>
            </div>
          </div>
          <button onClick={() => alert('Razorpay payment gateway initialized.')} className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: '1rem' }}>
            Pay with Razorpay <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}