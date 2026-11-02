import React, { useState } from 'react';
import { Search, Calendar, ArrowRight, MapPin, Star, ShoppingCart } from 'lucide-react';

const MOCK_CATEGORIES = [
  { id: 'cat_1', name: 'Backdrops & Mandaps', count: 42, icon: '🌸' },
  { id: 'cat_2', name: 'Lighting & Sound', count: 38, icon: '💡' },
  { id: 'cat_3', name: 'Tents & Seating', count: 56, icon: '⛺' },
  { id: 'cat_4', name: 'Catering Equipment', count: 29, icon: '🍲' },
  { id: 'cat_5', name: 'Event Services', count: 18, icon: '🎭' },
];

const MOCK_LISTINGS = [
  {
    id: 'lst_101',
    title: 'Traditional Floral Backdrop Set',
    category: 'Backdrops & Mandaps',
    pricePerDay: 2500,
    depositPerUnit: 1500,
    rating: 4.8,
    distanceKm: 3.2,
    image: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=600&q=80',
    description: 'Grand marigold and rose floral backdrop ideal for Mehendi & Sangeet functions.'
  },
  {
    id: 'lst_102',
    title: '40 PAR LED RGB Stage Lights Package',
    category: 'Lighting & Sound',
    pricePerDay: 4500,
    depositPerUnit: 3000,
    rating: 4.6,
    distanceKm: 5.1,
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=600&q=80',
    description: 'High intensity PAR lights with DMX controller and cables for stage setup.'
  },
  {
    id: 'lst_103',
    title: 'Royal Velvet Maharaja Chairs (Pair)',
    category: 'Tents & Seating',
    pricePerDay: 1800,
    depositPerUnit: 1000,
    rating: 4.9,
    distanceKm: 3.2,
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=600&q=80',
    description: 'Handcrafted wooden frame with red velvet cushion for bride/groom seating.'
  }
];

export default function HomePage({ addToCart }) {
  const [selectedCategory, setSelectedCategory] = useState('');

  return (
    <div>
      <div className="hero-banner">
        <h1 className="hero-title">Rent Decor & Hire Event Services in Jaipur</h1>
        <p className="hero-sub">Verified vendors, photo-checked handovers, escrow payments, and security deposit protection.</p>
        
        <div className="search-box">
          <div className="search-input-group">
            <Search size={18} color="#94a3b8" />
            <input type="text" placeholder="Search backdrops, lights, mandaps..." />
          </div>
          <div className="search-input-group">
            <Calendar size={18} color="#94a3b8" />
            <input type="text" defaultValue="24 Dec - 26 Dec" style={{ width: '120px' }} />
          </div>
          <button className="btn-dark">
            Find Gear <ArrowRight size={16} />
          </button>
        </div>
      </div>

      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: '700', marginBottom: '0.75rem' }}>Explore Categories</h2>
        <div className="category-grid">
          {MOCK_CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(selectedCategory === cat.name ? '' : cat.name)}
              className={`category-card ${selectedCategory === cat.name ? 'active' : ''}`}
            >
              <span style={{ fontSize: '1.5rem' }}>{cat.icon}</span>
              <div>
                <p style={{ fontWeight: '600', fontSize: '0.875rem' }}>{cat.name}</p>
                <p style={{ fontSize: '0.75rem', color: '#64748b' }}>{cat.count} listings</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Featured Rentals in Jaipur</h2>
          <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <MapPin size={12} /> Within 15 km
          </span>
        </div>

        <div className="listings-grid">
          {MOCK_LISTINGS.map(item => (
            <div key={item.id} className="product-card">
              <div>
                <div className="card-image-wrapper">
                  <img src={item.image} alt={item.title} />
                  <div className="price-tag">₹{item.pricePerDay} / day</div>
                </div>

                <div className="card-content">
                  <p style={{ fontSize: '0.75rem', fontWeight: '600', color: '#d97706', textTransform: 'uppercase' }}>{item.category}</p>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
                    <span>Deposit: <strong>₹{item.depositPerUnit}</strong></span>
                    <span style={{ color: '#64748b' }}>{item.distanceKm} km away</span>
                  </div>
                </div>
              </div>

              <div className="card-footer">
                <button 
                  onClick={() => addToCart(item)}
                  className="btn-primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  <ShoppingCart size={14} /> Add to Cart
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}