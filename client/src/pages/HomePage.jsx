import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';
import { Search, Calendar, ArrowRight, MapPin, ShoppingCart, Check } from 'lucide-react';

const CATEGORIES = [
  { id: 'cat_1', name: 'Backdrops & Mandaps', icon: '🌸' },
  { id: 'cat_2', name: 'Lighting & Sound', icon: '💡' },
  { id: 'cat_3', name: 'Tents & Seating', icon: '⛺' },
  { id: 'cat_4', name: 'Catering Equipment', icon: '🍲' },
];

const FALLBACK_LISTINGS = [
  {
    id: 'lst_101',
    title: 'Traditional Marigold & Rose Backdrop Set',
    category: 'Backdrops & Mandaps',
    pricePerDay: 2500,
    depositPerUnit: 1500,
    distanceKm: 3.2,
    image: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=600&q=80',
    description: 'Grand marigold and rose floral backdrop ideal for Mehendi & Sangeet functions.',
  },
  {
    id: 'lst_201',
    title: '40 PAR LED RGB Stage Lights Package',
    category: 'Lighting & Sound',
    pricePerDay: 4500,
    depositPerUnit: 3000,
    distanceKm: 5.1,
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=600&q=80',
    description: 'High intensity PAR lights with DMX controller and cables for stage setup.',
  },
  {
    id: 'lst_301',
    title: 'Royal Velvet Maharaja Chairs (Pair)',
    category: 'Tents & Seating',
    pricePerDay: 1800,
    depositPerUnit: 1000,
    distanceKm: 3.2,
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=600&q=80',
    description: 'Handcrafted wooden frame with red velvet cushion for bride and groom seating.',
  },
  {
    id: 'lst_401',
    title: 'Copper Chafing Dish Buffet Set (6 Units)',
    category: 'Catering Equipment',
    pricePerDay: 2200,
    depositPerUnit: 1200,
    distanceKm: 4.0,
    image: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80',
    description: 'Hammered copper buffet warmers with fuel holders and serving ladles.',
  },
];

export default function HomePage({ addToCart }) {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [addedId, setAddedId] = useState(null);

  useEffect(() => {
    const loadListings = async () => {
      setLoading(true);
      try {
        const data = await apiFetch('/listings');
        const raw = Array.isArray(data) ? data : data.listings || [];
        if (raw.length > 0) {
          setListings(
            raw.map((item) => ({
              ...item,
              id: item._id || item.id,
              image: item.images?.[0] || item.image || FALLBACK_LISTINGS[0].image,
              distanceKm: item.distanceKm ?? 3.5,
            }))
          );
        } else {
          setListings(FALLBACK_LISTINGS);
        }
      } catch {
        setListings(FALLBACK_LISTINGS);
      } finally {
        setLoading(false);
      }
    };

    loadListings();
  }, []);

  const filteredListings = listings.filter((item) => {
    const matchesCat = !selectedCategory || item.category === selectedCategory;
    const matchesSearch = item.title?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleAdd = (item) => {
    addToCart(item);
    setAddedId(item.id);
    setTimeout(() => setAddedId(null), 900);
  };

  return (
    <div>
      {!user && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fffbeb', border: '1px solid #fde68a', padding: '0.65rem 1rem', borderRadius: '0.6rem', marginBottom: '1rem', fontSize: '0.82rem' }}>
          <span>Sign in as a <strong>Customer</strong> to book rentals and track orders.</span>
          <Link to="/auth?role=customer" className="btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem', textDecoration: 'none' }}>
            Customer Login / Register
          </Link>
        </div>
      )}

      <div className="hero-banner">
        <h1 className="hero-title">Rent Decor & Event Gear in Jaipur</h1>
        <p className="hero-sub">
          Verified local vendors, photo-checked handovers, and refundable security deposit protection.
        </p>

        <div className="search-box">
          <div className="search-input-group">
            <Search size={18} color="#94a3b8" />
            <input
              type="text"
              placeholder="Search backdrops, lights, chairs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="search-input-group" style={{ borderRight: 'none' }}>
            <Calendar size={18} color="#94a3b8" />
            <input type="text" defaultValue="24 Dec - 26 Dec" />
          </div>
          <button className="btn-dark" type="button">
            Find Gear <ArrowRight size={16} />
          </button>
        </div>
      </div>

      <div style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.125rem', fontWeight: '700' }}>Explore Categories</h2>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              style={{ background: 'none', border: 'none', color: '#d97706', fontWeight: '600', fontSize: '0.85rem', cursor: 'pointer' }}
            >
              Show All ({listings.length})
            </button>
          )}
        </div>

        <div className="category-grid">
          {CATEGORIES.map((cat) => {
            const exactCount = listings.filter((l) => l.category === cat.name).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(selectedCategory === cat.name ? '' : cat.name)}
                className={`category-card ${selectedCategory === cat.name ? 'active' : ''}`}
              >
                <span style={{ fontSize: '1.5rem' }}>{cat.icon}</span>
                <div>
                  <p style={{ fontWeight: '600', fontSize: '0.875rem' }}>{cat.name}</p>
                  <p style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {exactCount} {exactCount === 1 ? 'listing' : 'listings'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: '700' }}>
            {selectedCategory
              ? `${selectedCategory} (${filteredListings.length})`
              : `All Featured Rentals (${filteredListings.length})`}
          </h2>
          <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <MapPin size={14} /> Within 15 km
          </span>
        </div>

        {loading ? (
          <p style={{ color: '#64748b', padding: '2rem 0' }}>Loading Jaipur catalog...</p>
        ) : (
          <div className="listings-grid">
            {filteredListings.map((item) => (
              <div key={item.id} className="product-card">
                <div>
                  <Link to={`/listings/${item.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="card-image-wrapper">
                      <img src={item.image} alt={item.title} />
                      <div className="price-tag">₹{item.pricePerDay} / day</div>
                    </div>
                  </Link>

                  <div className="card-content">
                    <p style={{ fontSize: '0.7rem', fontWeight: '700', color: '#d97706', textTransform: 'uppercase' }}>
                      {item.category}
                    </p>
                    <Link to={`/listings/${item.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                      <h3>{item.title}</h3>
                    </Link>
                    <p>{item.description}</p>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.75rem',
                        marginTop: '0.75rem',
                        paddingTop: '0.5rem',
                        borderTop: '1px solid #f1f5f9',
                      }}
                    >
                      <span>
                        Deposit: <strong>₹{item.depositPerUnit}</strong>
                      </span>
                      <span style={{ color: '#64748b' }}>{item.distanceKm} km away</span>
                    </div>
                  </div>
                </div>

                <div className="card-footer">
                  <button
                    type="button"
                    onClick={() => handleAdd(item)}
                    className="btn-primary"
                    style={{ width: '100%' }}
                  >
                    {addedId === item.id ? (
                      <>
                        <Check size={15} /> Added!
                      </>
                    ) : (
                      <>
                        <ShoppingCart size={15} /> Add to Cart
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}