import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { afterLogin } from '../utils/home';
import { ErrorBanner } from '../components/Feedback';
import ConsentCheckbox from '../components/ConsentCheckbox';

const EMPTY_FORM = { name: '', email: '', password: '', phone: '', consent: false };

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const [isRegister, setIsRegister] = useState(() => searchParams.get('mode') === 'register');
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const { user, saveSession } = useAuth();
  const [signedInOnArrival] = useState(() => Boolean(user));
  const navigate = useNavigate();
  const next = searchParams.get('next');

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { name, email, password, phone, consent } = form;
    try {
      const data = isRegister
        ? await api.post('/auth/register', { name, email, password, phone: phone || undefined, consent })
        : await api.post('/auth/login', { email, password });
      saveSession(data.user);
      navigate(afterLogin(data.user, next));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  if (signedInOnArrival && user) return <Navigate to={afterLogin(user, next)} replace />;

  return (
    <div className="panel-box auth-card">
      <div className="auth-intro">
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="muted">
          {isRegister
            ? 'Rent decor and book event services in Jaipur.'
            : 'Log in with your email and password to open your account.'}
        </p>
      </div>

      <ErrorBanner error={error} />

      <form onSubmit={handleSubmit} className="stack">
        {isRegister && (
          <label>
            Full name
            <input
              required
              maxLength={80}
              autoComplete="name"
              placeholder="e.g. Aarav Sharma"
              value={form.name}
              onChange={set('name')}
            />
          </label>
        )}
        <label>
          Email address
          <input
            type="email"
            required
            autoComplete="username"
            placeholder="you@example.com"
            value={form.email}
            onChange={set('email')}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={isRegister ? 8 : 1}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
            value={form.password}
            onChange={set('password')}
          />
        </label>
        {isRegister && (
          <>
            <label>
              Mobile (optional)
              <input
                type="tel"
                autoComplete="tel"
                placeholder="98290 12345"
                value={form.phone}
                onChange={set('phone')}
              />
            </label>
            <ConsentCheckbox
              checked={form.consent}
              onChange={(e) => setForm({ ...form, consent: e.target.checked })}
              purpose="provide bookings"
            />
          </>
        )}
        <button type="submit" disabled={loading} className="btn-primary wide">
          {loading ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
        </button>
      </form>

      <div className="auth-links">
        <p>
          {isRegister ? 'Already have an account?' : 'New customer?'}{' '}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError(null);
            }}
            className="link-button strong"
          >
            {isRegister ? 'Log in here' : 'Register now'}
          </button>
        </p>
        <p>
          Want to rent out your items? <Link to="/become-a-vendor">Apply to become a vendor</Link>
        </p>
        <p>
          <Link to="/browse">Continue browsing without an account</Link>
        </p>
      </div>
    </div>
  );
}
