import React, { useState } from 'react';
import { Routes, Route, NavLink, Link, useNavigate, Navigate } from 'react-router-dom';
import { ShoppingCart, User, Store, ShieldCheck, LogIn, LogOut } from 'lucide-react';
import { useAuth } from './context/AuthContext';

import HomePage from './pages/HomePage';
import CartPage from './pages/CartPage';
import VendorDashboardPage from './pages/VendorDashboardPage';
import AdminPage from './pages/AdminPage';
import AuthPage from './pages/AuthPage';

function ProtectedRoute({ allowedRoles, children }) {
  const { user } = useAuth();
  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to={`/auth?role=${allowedRoles[0]}`} replace />;
  }
  return children;
}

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

  const { user, logout } = useAuth();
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

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {user ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', background: '#1e293b', color: '#f59e0b', padding: '0.3rem 0.6rem', borderRadius: '0.4rem', fontWeight: '700' }}>
                  {user.name} ({user.role})
                </span>
                <button
                  onClick={() => { logout(); navigate('/auth'); }}
                  className="cart-button"
                  title="Logout"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', padding: '0.4rem 0.65rem' }}
                >
                  <LogOut size={15} /> Logout
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="btn-primary"
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem', textDecoration: 'none' }}
              >
                <LogIn size={14} /> Login / Register
              </Link>
            )}

            <button onClick={() => navigate('/cart')} className="cart-button" title="View Cart">
              <ShoppingCart size={18} />
              {totalItems > 0 && <span className="cart-badge">{totalItems}</span>}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        <Routes>
          <Route path="/" element={<HomePage addToCart={addToCart} />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route
            path="/cart"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <CartPage
                  cart={cart}
                  setCart={setCart}
                  onConfirmBooking={(newOrder) => setBookings([newOrder, ...bookings])}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor"
            element={
              <ProtectedRoute allowedRoles={['vendor']}>
                <VendorDashboardPage bookings={bookings} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminPage bookings={bookings} />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}