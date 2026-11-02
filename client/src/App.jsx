import React, { useState } from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, User, Store, ShieldCheck } from 'lucide-react';

import HomePage from './pages/HomePage';
import CartPage from './pages/CartPage';
import VendorDashboardPage from './pages/VendorDashboardPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  const [cart, setCart] = useState([]);
  const navigate = useNavigate();

  const addToCart = (listing) => {
    const existing = cart.find(item => item.id === listing.id);
    if (existing) {
      setCart(cart.map(item => item.id === listing.id ? { ...item, qty: item.qty + 1 } : item));
    } else {
      setCart([...cart, { ...listing, qty: 1, days: 2 }]);
    }
  };

  return (
    <div>
      <header className="app-header">
        <div className="header-container">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none' }}>
            <span className="brand-logo">UTSAV</span>
            <span className="pilot-badge">Jaipur Pilot</span>
          </Link>

          <div className="nav-links">
            <Link to="/" className="nav-link">
              <User size={14} /> Customer Home
            </Link>
            <Link to="/vendor" className="nav-link">
              <Store size={14} /> Vendor Dashboard
            </Link>
            <Link to="/admin" className="nav-link">
              <ShieldCheck size={14} /> Admin Panel
            </Link>
          </div>

          <button onClick={() => navigate('/cart')} className="cart-button">
            <ShoppingCart size={18} />
            {cart.length > 0 && (
              <span className="cart-badge">
                {cart.reduce((a, c) => a + c.qty, 0)}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="main-container">
        <Routes>
          <Route path="/" element={<HomePage addToCart={addToCart} />} />
          <Route path="/cart" element={<CartPage cart={cart} setCart={setCart} />} />
          <Route path="/vendor" element={<VendorDashboardPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </main>
    </div>
  );
}