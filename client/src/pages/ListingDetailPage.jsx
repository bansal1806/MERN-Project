import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Star, ShieldCheck, Truck, Wrench, ShoppingCart, Calendar, Check } from 'lucide-react';

const MOCK_DETAILS = {
  lst_101: {
    id: 'lst_101',
    title: 'Traditional Marigold & Rose Backdrop Set',
    vendorName: 'Royal Decorators Jaipur',
    vendorRating: 4.8,
    category: 'Backdrops & Mandaps',
    pricePerDay: 2500,
    depositPerUnit: 1500,
    distanceKm: 3.2,
    stock: 3,
    minDays: 1,
    maxDays: 7,
    deliveryFee: 350,
    setupFee: 500,
    images: [
      'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Grand handcrafted marigold and rose floral backdrop frame ideal for Mehendi, Haldi, Sangeet, and home festive functions. Includes sturdy metal stand and brass hanging bells.',
    bulkPricing: [
      { minQty: 2, pricePerDay: 2250 },
      { minQty: 5, pricePerDay: 2000 },
    ],
    reviews: [
      { id: 'r1', user: 'Priya S.', rating: 5, date: 'Nov 2026', text: 'Installed on time and looked fresh in photos!' },
      { id: 'r2', user: 'Rohit M.', rating: 4.5, date: 'Oct 2026', text: 'Smooth pickup and full deposit refunded in 24 hours.' },
    ],
  },
};

export default function ListingDetailPage({ addToCart }) {
  const { id } = useParams();
  const navigate = useNavigate();

  // Fallback to lst_101 if an ID isn't in the mock map yet
  const item = MOCK_DETAILS[id] || { ...MOCK_DETAILS.lst_101, id };

  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [days, setDays] = useState(2);
  const [includeDelivery, setIncludeDelivery] = useState(true);
  const [includeSetup, setIncludeSetup] = useState(true);
  const [added, setAdded] = useState(false);

  // Check bulk discount tier
  const applicableTier = [...(item.bulkPricing || [])]
    .reverse()
    .find((tier) => qty >= tier.minQty);
  const effectivePricePerDay = applicableTier ? applicableTier.pricePerDay : item.pricePerDay;

  const handleAddToCart = () => {
    addToCart({
      ...item,
      pricePerDay: effectivePricePerDay,
      qty,
      days,
      includeDelivery,
      includeSetup,
    });
    setAdded(true);
    setTimeout(() => navigate('/cart'), 600);
  };

  return (
    <div style={{ maxWidth: '1050px', margin: '0 auto' }}>
      <Link
        to="/"
        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#475569', textDecoration: 'none', fontSize: '0.85rem', fontWeight: '600', marginBottom: '1rem' }}
      >
        <ArrowLeft size={16} /> Back to Rentals
      </Link>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {/* Left: Photos & Details */}
        <div>
          <div className="panel-box" style={{ padding: '1rem' }}>
            <img
              src={item.images[activeImg]}
              alt={item.title}
              style={{ width: '100%', height: '320px', objectFit: 'cover', borderRadius: '0.5rem' }}
            />
            {item.images.length > 1 && (
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                {item.images.map((img, idx) => (
                  <img
                    key={idx}
                    src={img}
                    alt="Thumbnail"
                    onClick={() => setActiveImg(idx)}
                    style={{
                      width: '64px',
                      height: '64px',
                      objectFit: 'cover',
                      borderRadius: '0.4rem',
                      cursor: 'pointer',
                      border: activeImg === idx ? '2px solid #d97706' : '1px solid #e2e8f0',
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="panel-box">
            <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#d97706', textTransform: 'uppercase' }}>
              {item.category}
            </span>
            <h1 style={{ fontSize: '1.45rem', fontWeight: '800', margin: '0.25rem 0 0.5rem' }}>{item.title}</h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', fontSize: '0.8rem', color: '#64748b', marginBottom: '1rem' }}>
              <span>Vendor: <strong>{item.vendorName}</strong></span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: '#0f172a', fontWeight: '600' }}>
                <Star size={14} color="#f59e0b" fill="#f59e0b" /> {item.vendorRating}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                <MapPin size={14} /> {item.distanceKm} km away
              </span>
            </div>

            <p style={{ fontSize: '0.875rem', color: '#334155', lineHeight: '1.6' }}>{item.description}</p>

            {item.bulkPricing?.length > 0 && (
              <div style={{ marginTop: '1.25rem', padding: '0.75rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '0.5rem' }}>
                <p style={{ fontSize: '0.8rem', fontWeight: '700', color: '#92400e', marginBottom: '0.35rem' }}>
                  Bulk Organiser Rates (B2B Discount)
                </p>
                {item.bulkPricing.map((t) => (
                  <p key={t.minQty} style={{ fontSize: '0.78rem', color: '#78350f' }}>
                    • Rent {t.minQty}+ units: <strong>₹{t.pricePerDay}/day</strong> per unit
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Verified Reviews */}
          <div className="panel-box">
            <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.75rem' }}>
              Verified Booker Reviews ({item.reviews.length})
            </h3>
            {item.reviews.map((rev) => (
              <div key={rev.id} style={{ padding: '0.75rem 0', borderBottom: '1px solid #f1f5f9', fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700' }}>
                  <span>{rev.user}</span>
                  <span style={{ color: '#d97706' }}>★ {rev.rating} • {rev.date}</span>
                </div>
                <p style={{ color: '#475569', marginTop: '0.25rem' }}>{rev.text}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Availability & Booking Box */}
        <div className="panel-box" style={{ height: 'fit-content', position: 'sticky', top: '5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <span style={{ fontSize: '1.5rem', fontWeight: '800' }}>₹{effectivePricePerDay}</span>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}> / day</span>
            </div>
            <span style={{ fontSize: '0.75rem', background: '#dcfce7', color: '#166534', padding: '0.2rem 0.5rem', borderRadius: '0.35rem', fontWeight: '700' }}>
              {item.stock} available
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem', fontSize: '0.8rem' }}>
            <div>
              <label style={{ display: 'block', fontWeight: '600', marginBottom: '0.25rem' }}>Quantity</label>
              <input
                type="number"
                min={1}
                max={item.stock}
                value={qty}
                onChange={(e) => setQty(Math.max(1, Math.min(item.stock, Number(e.target.value))))}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '0.4rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: '600', marginBottom: '0.25rem' }}>Rental Days</label>
              <input
                type="number"
                min={item.minDays}
                max={item.maxDays}
                value={days}
                onChange={(e) => setDays(Math.max(1, Number(e.target.value)))}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '0.4rem' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.82rem', marginBottom: '1rem', padding: '0.75rem', background: '#f8fafc', borderRadius: '0.5rem' }}>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Truck size={15} color="#475569" /> Doorstep Delivery (+₹{item.deliveryFee})
              </span>
              <input type="checkbox" checked={includeDelivery} onChange={(e) => setIncludeDelivery(e.target.checked)} />
            </label>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Wrench size={15} color="#475569" /> On-site Setup (+₹{item.setupFee})
              </span>
              <input type="checkbox" checked={includeSetup} onChange={(e) => setIncludeSetup(e.target.checked)} />
            </label>
          </div>

          <div style={{ fontSize: '0.8rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '0.4rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Rent ({qty} × {days} days)</span>
              <strong>₹{effectivePricePerDay * qty * days}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Refundable Security Deposit</span>
              <strong>₹{item.depositPerUnit * qty}</strong>
            </div>
          </div>

          <button type="button" onClick={handleAddToCart} className="btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}>
            {added ? (
              <><Check size={16} /> Added! Opening Cart...</>
            ) : (
              <><ShoppingCart size={16} /> Add to Cart & Proceed</>
            )}
          </button>

          <p style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <ShieldCheck size={15} color="#16a34a" /> Money held in escrow until photo-verified delivery.
          </p>
        </div>
      </div>
    </div>
  );
}