import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShoppingBag, Trash2, ShieldCheck, Truck, Calendar, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';

export default function CartPage({ cart, setCart, onConfirmBooking }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [startDate, setStartDate] = useState('2026-12-24');
  const [endDate, setEndDate] = useState('2026-12-26');
  const [includeDelivery, setIncludeDelivery] = useState(true);
  const [includeSetup, setIncludeSetup] = useState(true);
  const [protectionPlan, setProtectionPlan] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const days = Math.max(
    1,
    Math.ceil((new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24)) || 1
  );

  const rentTotal = cart.reduce((sum, item) => sum + item.pricePerDay * item.qty * days, 0);
  const depositTotal = cart.reduce((sum, item) => sum + (item.depositPerUnit || 0) * item.qty, 0);
  const deliveryFee = cart.length > 0 && includeDelivery ? 350 : 0;
  const setupFee = cart.length > 0 && includeSetup ? 500 : 0;
  const protectionFee = cart.length > 0 && protectionPlan ? Math.max(99, Math.round(rentTotal * 0.05)) : 0;
  const convenienceFee = cart.length > 0 ? Math.min(199, Math.max(29, Math.round(rentTotal * 0.02))) : 0;
  const grandTotal = rentTotal + depositTotal + deliveryFee + setupFee + protectionFee + convenienceFee;

  const updateQty = (id, delta) => {
    setCart(
      cart
        .map((item) => (item.id === id ? { ...item, qty: Math.max(0, item.qty + delta) } : item))
        .filter((item) => item.qty > 0)
    );
  };

  const finalizeBookingUI = (createdOrder = {}) => {
    onConfirmBooking({
      id: createdOrder._id || createdOrder.id || `b_${Date.now()}`,
      bookingNo: createdOrder.bookingNo || `UR-2026-000${Math.floor(100 + Math.random() * 900)}`,
      customerName: user?.name || 'Customer',
      title: cart.map((c) => `${c.title} (x${c.qty})`).join(', '),
      dates: `${startDate} to ${endDate}`,
      total: grandTotal,
      status: createdOrder.status || 'pending_vendor',
    });

    setCart([]);
    navigate('/bookings');
  };

  const handleRazorpayCheckout = async () => {
    if (cart.length === 0) return;
    setError('');
    setSubmitting(true);

    const payload = {
      items: cart.map((item) => ({
        listingId: item.id,
        title: item.title,
        qty: item.qty,
        pricePerDay: item.pricePerDay,
        depositPerUnit: item.depositPerUnit || 0,
      })),
      startDate,
      endDate,
      days,
      deliveryFee,
      setupFee,
      protectionFee,
      convenienceFee,
      depositAmount: depositTotal,
      totalAmount: grandTotal,
    };

    try {
      // 1. Create booking & Razorpay order on backend
      const orderData = await apiFetch('/payments/create-order', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const razorpayOrderId = orderData.razorpayOrderId || orderData.order?.id || orderData.id;
      const razorpayKey = orderData.key || import.meta.env.VITE_RAZORPAY_KEY_ID;
      const amountInPaise = orderData.amount || grandTotal * 100;

      if (!window.Razorpay) {
        throw new Error('Razorpay SDK failed to load. Check your internet connection.');
      }

      if (!razorpayKey || !razorpayOrderId) {
        throw new Error('Backend did not return a Razorpay order ID or key.');
      }

      // 2. Open Razorpay Checkout Modal
      const options = {
        key: razorpayKey,
        amount: amountInPaise,
        currency: 'INR',
        name: 'Utsav Rent',
        description: `Jaipur Event Rental (${cart.length} item${cart.length > 1 ? 's' : ''})`,
        order_id: razorpayOrderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: {
          color: '#f59e0b',
        },
        handler: async function (response) {
          try {
            // 3. Verify signature on backend so escrow booking moves to pending_vendor
            const verifyData = await apiFetch('/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                bookingId: orderData.bookingId || orderData.booking?._id,
              }),
            });

            finalizeBookingUI(verifyData.booking || orderData.booking || {});
          } catch (verifyErr) {
            setError(verifyErr.message || 'Payment verification failed. Contact support.');
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: function () {
            setSubmitting(false);
            setError('Payment window closed before completion.');
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function (resp) {
        setSubmitting(false);
        setError(resp.error?.description || 'Razorpay payment failed.');
      });
      rzp.open();
    } catch (err) {
      setSubmitting(false);
      setError(err.message || 'Could not initialize Razorpay checkout.');
    }
  };

  if (cart.length === 0) {
    return (
      <div className="panel-box" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
        <ShoppingBag size={42} color="#94a3b8" style={{ margin: '0 auto 0.75rem' }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '0.35rem' }}>Your Rental Cart is Empty</h2>
        <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.25rem' }}>
          Browse backdrops, stage lights, seating, and catering gear in Jaipur.
        </p>
        <Link to="/" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex' }}>
          Explore Catalog
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <h1 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '1rem' }}>Rental Cart ({cart.length})</h1>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem', padding: '0.75rem', background: '#f8fafc', borderRadius: '0.5rem', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '600' }}>
              <Calendar size={14} color="#d97706" /> Start:
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ padding: '0.3rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '600' }}>
              End:
              <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} style={{ padding: '0.3rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
            </label>
            <span style={{ alignSelf: 'center', fontWeight: '700', color: '#d97706' }}>({days} {days === 1 ? 'day' : 'days'})</span>
          </div>

          {cart.map((item) => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 0', borderBottom: '1px solid #f1f5f9', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <img src={item.image} alt={item.title} style={{ width: '56px', height: '56px', borderRadius: '0.45rem', objectFit: 'cover' }} />
                <div>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: '700' }}>{item.title}</h3>
                  <p style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    ₹{item.pricePerDay}/day • Refundable Deposit: ₹{item.depositPerUnit || 0}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <button type="button" onClick={() => updateQty(item.id, -1)} style={qtyBtnStyle}>-</button>
                <span style={{ fontSize: '0.85rem', fontWeight: '700', minWidth: '20px', textAlign: 'center' }}>{item.qty}</span>
                <button type="button" onClick={() => updateQty(item.id, 1)} style={qtyBtnStyle}>+</button>
                <button type="button" onClick={() => updateQty(item.id, -item.qty)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', marginLeft: '0.35rem' }} title="Remove">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="panel-box" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.82rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: '800' }}>Fulfillment & Protection</h3>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><Truck size={15} color="#d97706" /> Doorstep Delivery & Pickup (₹350)</span>
            <input type="checkbox" checked={includeDelivery} onChange={(e) => setIncludeDelivery(e.target.checked)} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
            <span>On-Site Installation & Setup (₹500)</span>
            <input type="checkbox" checked={includeSetup} onChange={(e) => setIncludeSetup(e.target.checked)} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><ShieldCheck size={15} color="#16a34a" /> Damage Protection Plan (5%, covers up to ₹5,000)</span>
            <input type="checkbox" checked={protectionPlan} onChange={(e) => setProtectionPlan(e.target.checked)} />
          </label>
        </div>
      </div>

      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.85rem' }}>Escrow Payment Summary</h2>

        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.6rem', borderRadius: '0.45rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.85rem' }}>
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.82rem', color: '#475569', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.85rem', marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rental Total ({days} days)</span><span>₹{rentTotal}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Refundable Security Deposit</span><span>₹{depositTotal}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Delivery & Setup</span><span>₹{deliveryFee + setupFee}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Damage Protection</span><span>₹{protectionFee}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Convenience Fee</span><span>₹{convenienceFee}</span></div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: '1.05rem', marginBottom: '1rem' }}>
          <span>Total Payable</span>
          <span style={{ color: '#d97706' }}>₹{grandTotal}</span>
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={handleRazorpayCheckout}
          className="btn-primary"
          style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}
        >
          {submitting ? 'Opening Razorpay...' : 'Pay with Razorpay'}
        </button>
      </div>
    </div>
  );
}

const qtyBtnStyle = {
  width: '26px',
  height: '26px',
  borderRadius: '0.35rem',
  border: '1px solid #cbd5e1',
  background: '#fff',
  fontWeight: '700',
  cursor: 'pointer',
};