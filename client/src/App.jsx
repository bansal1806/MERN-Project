import { lazy, Suspense } from 'react';
import { Routes, Route, NavLink, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { ShoppingCart, Compass, Store, ShieldCheck, LogIn, LogOut, CalendarCheck, FileText } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useCart } from './hooks/useCart';
import NotificationsBell from './components/NotificationsBell';
import { Loading } from './components/Feedback';
import { homeFor } from './utils/home';

import LandingPage from './pages/LandingPage';
import BrowsePage from './pages/BrowsePage';
import { PrivacyPage, TermsPage } from './pages/LegalPage';
import CartPage from './pages/CartPage';
import ProfilePage from './pages/ProfilePage';
const VendorDashboardPage = lazy(() => import('./pages/VendorDashboardPage'));
const VendorOnboardingPage = lazy(() => import('./pages/VendorOnboardingPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
import AuthPage from './pages/AuthPage';
import NewPasswordPage from './pages/NewPasswordPage';
import VendorApplyPage from './pages/VendorApplyPage';
import ListingDetailPage from './pages/ListingDetailPage';
import BookingsPage from './pages/BookingsPage';
import QuotesPage from './pages/QuotesPage';
import VendorPublicPage from './pages/VendorPublicPage';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (!user && loading) return <Loading />;
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(pathname + search)}`} replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return children;
}

function HomeRoute() {
  const { user } = useAuth();
  return user ? <Navigate to={homeFor(user)} replace /> : <LandingPage />;
}

const navClass = ({ isActive }) => `nav-link ${isActive ? 'active' : ''}`;

export default function App() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const mustChangePassword = Boolean(user?.mustChangePassword);

  return (
    <div>
      <header className="app-header">
        <div className="header-container">
          <Link to="/" className="brand-group">
            <img src="/logo.png" alt="Utsav Rent home" className="brand-logo-img" />
            <span className="brand-name">Utsav Rent</span>
          </Link>

          {!mustChangePassword && (
            <nav className="nav-links">
              <NavLink to="/browse" className={navClass}>
                <Compass size={15} /> Explore
              </NavLink>
              {(!user || user.role === 'customer') && (
                <>
                  <NavLink to="/quotes" className={navClass}>
                    <FileText size={15} /> Custom Quotes
                  </NavLink>
                  <NavLink to="/bookings" className={navClass}>
                    <CalendarCheck size={15} /> My Bookings
                  </NavLink>
                </>
              )}
              {!user && (
                <NavLink to="/become-a-vendor" className={navClass}>
                  <Store size={15} /> Become a Vendor
                </NavLink>
              )}
              {user?.role === 'vendor' && (
                <NavLink to="/vendor" className={navClass}>
                  <Store size={15} /> Vendor Desk
                </NavLink>
              )}
              {user?.role === 'admin' && (
                <NavLink to="/admin" className={navClass}>
                  <ShieldCheck size={15} /> Admin Panel
                </NavLink>
              )}
            </nav>
          )}

          <div className="header-actions">
            {user ? (
              <>
                {!mustChangePassword && (
                  <>
                    <NotificationsBell />
                    <Link to="/profile" title="Profile and settings" className="user-chip">
                      {user.name} ({user.role})
                    </Link>
                  </>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    window.location.assign('/');
                  }}
                  className="cart-button logout-button"
                  title="Logout"
                >
                  <LogOut size={15} /> Logout
                </button>
              </>
            ) : (
              <Link to="/auth" className="btn-primary login-link">
                <LogIn size={14} />
                <span>
                  Login<span className="login-extra"> / Register</span>
                </span>
              </Link>
            )}

            {!mustChangePassword && (!user || user.role === 'customer') && (
              <button type="button" onClick={() => navigate('/cart')} className="cart-button" title="View Cart">
                <ShoppingCart size={18} />
                {count > 0 && <span className="cart-badge">{count}</span>}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="main-container">
        {mustChangePassword ? (
          <NewPasswordPage />
        ) : (
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<HomeRoute />} />
              <Route path="/browse" element={<BrowsePage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/listings/:id" element={<ListingDetailPage />} />
              <Route path="/vendors/:id" element={<VendorPublicPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/become-a-vendor" element={<VendorApplyPage />} />
              <Route
                path="/quotes"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <QuotesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/requirements/:id"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <QuotesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'vendor', 'admin']}>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <BookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/:id"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <BookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cart"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CartPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/vendor/onboarding"
                element={
                  <ProtectedRoute allowedRoles={['vendor']}>
                    <VendorOnboardingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/vendor/*"
                element={
                  <ProtectedRoute allowedRoles={['vendor']}>
                    <VendorDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/*"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        )}
      </main>
    </div>
  );
}
