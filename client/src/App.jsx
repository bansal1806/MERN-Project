import React, { useState } from 'react';
import { Routes, Route, NavLink, Link, useNavigate, Navigate } from 'react-router-dom';
import { ShoppingCart, User, Store, ShieldCheck } from 'lucide-react';

import HomePage from './pages/HomePage';
import CartPage from './pages/CartPage';
import VendorDashboardPage from './pages/VendorDashboardPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  const [cart, setCart] = useState([]);
  const [bookings, setBookings] = useState([
    {
      id: 'b_101',
      bookingNo: 'UR-2026-000123',
      customerName: 'Priya Sharma',
      title: 'Traditional Floral Backdrop Set',
      dates: '24 Dec - 26 Dec',
      total: 4000,
      status: 'DELIVERED',
    },
  ]);

  const navigate = useNavigate();

  const addToCart = (listing) => {
    const existing = cart.find((item) => item.id === listing.id);
    if (existing) {
      setCart(cart.map((item) => (item.id === listing.id ? { ...item, qty: item.qty + 1 } : item)));
    } else {
      setCart([...cart, { ...listing, qty: 1 }]);
    }
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div>
      <header className="app-header">
        <div className="header-container">
          <Link to="/" className="brand-group" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none' }}>
      <img
        src="/logo.png"
        alt="Utsav Rent Logo"
        style={{ height: '2.25rem', width: 'auto', objectFit: 'contain', borderRadius: '0.25rem' }}
      />
      <span style={{ color: '#ffffff', fontWeight: '800', fontSize: '1.15rem', letterSpacing: '0.03em' }}>
        UTSAV RENT
      </span>
    </Link>

          <nav className="nav-links">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <User size={15} /> Customer Home
            </NavLink>
            <NavLink to="/vendor" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Store size={15} /> Vendor Desk
            </NavLink>
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={15} /> Admin Panel
            </NavLink>
          </nav>

          <button onClick={() => navigate('/cart')} className="cart-button" title="View Cart">
            <ShoppingCart size={18} />
            {totalItems > 0 && <span className="cart-badge">{totalItems}</span>}
          </button>
        </div>
      </header>

      <main className="main-container">
        <Routes>
          <Route path="/" element={<HomePage addToCart={addToCart} />} />
          <Route
            path="/cart"
            element={
              <CartPage
                cart={cart}
                setCart={setCart}
                onConfirmBooking={(newOrder) => setBookings([newOrder, ...bookings])}
              />
            }
          />
          <Route path="/vendor" element={<VendorDashboardPage bookings={bookings} />} />
          <Route path="/admin" element={<AdminPage bookings={bookings} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}