import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Star, ShieldCheck, Truck, Calendar, ShoppingCart, Check } from 'lucide-react';
import { apiFetch } from '../services/api';

const FALLBACK_CATALOG = {
  lst_101: {
    id: 'lst_101',
    title: 'Traditional Marigold & Rose Backdrop Set',
    category: 'Backdrops & Mandaps',
    vendorName: 'Royal Decorators Jaipur',
    pricePerDay: 2500,
    depositPerUnit: 1500,
    distanceKm: 3.2,
    rating: 4.8,
    reviewsCount: 24,
    stock: 3,
    image: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=900&q=80',
    description:
      'Grand 12x10 ft marigold and rose floral backdrop frame ideal for Mehendi, Haldi, and Sangeet functions. Includes brass hanging bells and warm uplights.',
  },
  lst_201: {
    id: 'lst_201',
    title: '40 PAR LED RGB Stage Lights Package',
    category: 'Lighting & Sound',
    vendorName: 'PinkCity Lights & DJ',
    pricePerDay: 4500,
    depositPerUnit: 3000,
    distanceKm: 5.1,
    rating: 4.7,
    reviewsCount: 15,
    stock: 4,
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=900&q=80',
    description:
      'High-intensity RGB PAR cans with DMX controller, stands, and heavy-duty cabling for wedding stages and college fests.',
  },
  lst_301: {
    id: 'lst_301',
    title: 'Royal Velvet Maharaja Chairs (Pair)',
    category: 'Tents & Seating',
    vendorName: 'Shree Ram Tent House',
    pricePerDay: 1800,
    depositPerUnit: 1000,
    distanceKm: 3.2,
    rating: 4.9,
    reviewsCount: 31,
    stock: 5,
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=900&q=80',
    description:
      'Hand-carved teakwood frame with crimson velvet upholstery for bride and groom stage seating.',
  },
  lst_401: {
    id: 'lst_401',
    title: 'Copper Chafing Dish Buffet Set (6 Units)',
    category: 'Catering Equipment',
    vendorName: 'Jaipur Royal Caterers',
    pricePerDay: 2200,
    depositPerUnit: 1200,
    distanceKm: 4.0,
    rating: 4.6,
    reviewsCount: 19,
    stock: 6,
    image: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=900&q=80',
    description:
      'Hammered copper buffet warmers with fuel holders and matching serving ladles.',
  },
};

export default function ListingDetailPage({ addToCart }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [days, setDays] = useState(2);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const data = await apiFetch(`/listings/${id}`);
        const raw = data.listing || data;
        setItem({
          ...raw,
          id: raw._id || raw.id || id,
          vendorName: raw.vendor?.businessName || raw.vendorName || 'Verified Jaipur Vendor',
          image: raw.images?.[0] || raw.image || FALLBACK_CATALOG.lst_101.image,
          distanceKm: raw.distanceKm ?? 3.5,
          rating: raw.rating ?? 4.8,
          reviewsCount: raw.reviewsCount ?? 18,
          stock: raw.quantity ?? raw.stock ?? 4,
        });
      } catch {
        setItem(FALLBACK_CATALOG[id] || { ...FALLBACK_CATALOG.lst_101, id });
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  if (loading || !item) {
    return <div className="panel-box">Loading listing details...</div>;
  }

  const rentSubtotal = item.pricePerDay * qty * days;
  const depositSubtotal = (item.depositPerUnit || 0) * qty;

  const handleAddAndProceed = () => {
    addToCart({ ...item, qty, days });
    setAdded(true);
    setTimeout(() => navigate('/cart'), 450);
  };

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto' }}>
      <Link
        to="/"
        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', fontWeight: '700', color: '#475569', textDecoration: 'none', marginBottom: '1rem' }}
      >
        <ArrowLeft size={15} /> Back to Catalog
      </Link>

      <div className="panel-box" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
        <div>
          <img
            src={item.image}
            alt={item.title}
            style={{ width: '100%', height: '320px', objectFit: 'cover', borderRadius: '0.65rem', border: '1px solid #e2e8f0' }}
          />
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem', fontSize: '0.78rem', color: '#475569', flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <Star size={14} color="#f59e0b" fill="#f59e0b" /> <strong>{item.rating}</strong> ({item.reviewsCount} reviews)
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <MapPin size={14} color="#d97706" /> {item.distanceKm} km away in Jaipur
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <ShieldCheck size={14} color="#16a34a" /> Photo-Verified Handover
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#d97706', textTransform: 'uppercase' }}>
              {item.category}
            </span>
            <h1 style={{ fontSize: '1.45rem', fontWeight: '800', marginTop: '0.2rem' }}>{item.title}</h1>
            <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
              Vendor: <strong>{item.vendorName}</strong> • {item.stock} units available
            </p>
            <p style={{ fontSize: '0.86rem', color: '#334155', lineHeight: 1.55, marginTop: '0.85rem' }}>
              {item.description}
            </p>
          </div>

          <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.6rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '1.35rem', fontWeight: '800' }}>₹{item.pricePerDay}</span>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}> / day</span>
              </div>
              <span style={{ fontSize: '0.78rem', background: '#fef3c7', color: '#92400e', padding: '0.25rem 0.55rem', borderRadius: '0.35rem', fontWeight: '700' }}>
                Deposit: ₹{item.depositPerUnit}/unit
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', fontSize: '0.8rem' }}>
              <label style={{ fontWeight: '600' }}>
                Quantity
                <input
                  type="number"
                  min={1}
                  max={item.stock || 10}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </label>
              <label style={{ fontWeight: '600' }}>
                <Calendar size={13} style={{ display: 'inline', marginRight: '4px' }} />
                Rental Days
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={days}
                  onChange={(e) => setDays(Math.max(1, Number(e.target.value)))}
                  style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </label>
            </div>

            <div style={{ fontSize: '0.8rem', color: '#475569', borderTop: '1px solid #e2e8f0', paddingTop: '0.6rem', display: 'flex', justifyContent: 'space-between' }}>
              <span>Rent ({qty} × {days}d): <strong>₹{rentSubtotal}</strong></span>
              <span>Refundable Deposit: <strong>₹{depositSubtotal}</strong></span>
            </div>

            <button type="button" onClick={handleAddAndProceed} className="btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}>
              {added ? (
                <>
                  <Check size={16} /> Added! Opening Cart...
                </>
              ) : (
                <>
                  <ShoppingCart size={16} /> Add to Cart & Proceed
                </>
              )}
            </button>
          </div>

          <p style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Truck size={14} color="#d97706" /> Doorstep Jaipur delivery & setup selectable at checkout.
          </p>
        </div>
      </div>
    </div>
  );
}