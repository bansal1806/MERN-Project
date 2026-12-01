import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { User, Store, ShieldCheck, Lock, Mail, Building2, Phone } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { ErrorBanner } from '../components/Feedback';

const ROLES = [
  { id: 'customer', label: 'Customer', Icon: User },
  { id: 'vendor', label: 'Vendor', Icon: Store },
  { id: 'admin', label: 'Admin', Icon: ShieldCheck },
];

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  phone: '',
  businessName: '',
  adminCode: '',
  consent: false,
};

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const [isRegister, setIsRegister] = useState(() => searchParams.get('mode') === 'register');
  const [role, setRole] = useState(searchParams.get('role') || 'customer');
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const { user, saveSession } = useAuth();
  const [signedInOnArrival] = useState(() => Boolean(user));
  const navigate = useNavigate();
  const field = (key) => (e) =>
    setForm({
      ...form,
      [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const body = isRegister
        ? {
            name: form.name,
            email: form.email,
            password: form.password,
            phone: form.phone || undefined,
            role,
            businessName: role === 'vendor' ? form.businessName : undefined,
            adminCode: role === 'admin' ? form.adminCode : undefined,
            consent: form.consent,
          }
        : { email: form.email, password: form.password, role };
      const data = await api.post(isRegister ? '/auth/register' : '/auth/login', body);
      saveSession(data.user);
      if (data.user.role === 'vendor')
        navigate(data.user.vendorStatus === 'approved' ? '/vendor' : '/vendor/onboarding');
      else if (data.user.role === 'admin') navigate('/admin');
      else navigate(searchParams.get('next') || '/browse');
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  if (signedInOnArrival && user) {
    const home = { vendor: '/vendor', admin: '/admin' }[user.role] ?? '/browse';
    return <Navigate to={searchParams.get('next') || home} replace />;
  }

  return (
    <div style={{ maxWidth: '430px', margin: '2rem auto' }}>
      <div className="panel-box" style={{ padding: '2rem' }}>
        <h1
          style={{
            fontSize: '1.45rem',
            fontWeight: '800',
            textAlign: 'center',
            marginBottom: '0.25rem',
          }}
        >
          {isRegister ? 'Create Utsav Account' : 'Sign In to Utsav'}
        </h1>
        <p
          style={{
            fontSize: '0.8rem',
            color: 'var(--color-ink-muted)',
            textAlign: 'center',
            marginBottom: '1.25rem',
          }}
        >
          Select your role to continue
        </p>

        <div className="segmented role-tabs">
          {ROLES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={role === id ? 'active' : ''}
              onClick={() => {
                setRole(id);
                setError(null);
              }}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        <ErrorBanner error={error} />

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {isRegister && (
            <div>
              <label style={labelStyle} htmlFor="auth-name">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                placeholder="e.g. Aarav Sharma"
                value={form.name}
                onChange={field('name')}
                style={inputStyle}
                required
              />
            </div>
          )}

          {isRegister && role === 'vendor' && (
            <div>
              <label style={labelStyle} htmlFor="auth-business">
                <Building2 size={13} style={{ display: 'inline', marginRight: '4px' }} />
                Business / Shop Name
              </label>
              <input
                id="auth-business"
                type="text"
                placeholder="e.g. Royal Decorators Jaipur"
                value={form.businessName}
                onChange={field('businessName')}
                style={inputStyle}
                required
                minLength={2}
              />
            </div>
          )}

          <div>
            <label style={labelStyle} htmlFor="auth-email">
              <Mail size={13} style={{ display: 'inline', marginRight: '4px' }} />
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              placeholder={`${role}@utsavrent.in`}
              value={form.email}
              onChange={field('email')}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="auth-password">
              <Lock size={13} style={{ display: 'inline', marginRight: '4px' }} />
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              placeholder="At least 8 characters"
              value={form.password}
              onChange={field('password')}
              style={inputStyle}
              required
              minLength={isRegister ? 8 : 1}
            />
          </div>

          {isRegister && (
            <div>
              <label style={labelStyle} htmlFor="auth-phone">
                <Phone size={13} style={{ display: 'inline', marginRight: '4px' }} />
                Mobile (optional)
              </label>
              <input
                id="auth-phone"
                type="tel"
                placeholder="98290 12345"
                value={form.phone}
                onChange={field('phone')}
                style={inputStyle}
              />
            </div>
          )}

          {isRegister && role === 'admin' && (
            <div>
              <label style={labelStyle} htmlFor="auth-admin-code">
                Admin Secret Key
              </label>
              <input
                id="auth-admin-code"
                type="password"
                placeholder="Enter admin key"
                value={form.adminCode}
                onChange={field('adminCode')}
                style={inputStyle}
                required
              />
            </div>
          )}

          {isRegister && (
            <label className="consent">
              <input type="checkbox" checked={form.consent} onChange={field('consent')} required />
              <span>
                I agree to the Utsav Rent{' '}
                <a href="/terms" target="_blank" rel="noreferrer">
                  terms
                </a>{' '}
                and{' '}
                <a href="/privacy" target="_blank" rel="noreferrer">
                  privacy policy
                </a>
                , and consent to my data being used to provide bookings, as required by India's Digital Personal Data
                Protection Act, 2023.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary"
            style={{
              width: '100%',
              justifyContent: 'center',
              padding: '0.7rem',
              marginTop: '0.25rem',
            }}
          >
            {loading
              ? 'Please wait...'
              : isRegister
                ? `Register as ${role.toUpperCase()}`
                : `Login as ${role.toUpperCase()}`}
          </button>
        </form>

        <div
          style={{
            textAlign: 'center',
            marginTop: '1.25rem',
            fontSize: '0.8rem',
            color: 'var(--color-ink-soft)',
          }}
        >
          {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError(null);
            }}
            className="link-button strong"
          >
            {isRegister ? 'Login here' : 'Register now'}
          </button>
        </div>
        <p
          style={{
            textAlign: 'center',
            marginTop: '0.75rem',
            fontSize: '0.75rem',
          }}
        >
          <Link to="/browse">Continue browsing without an account</Link>
        </p>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: '600',
  marginBottom: '0.3rem',
  color: 'var(--color-ink-soft)',
};

const inputStyle = {
  width: '100%',
  padding: '0.55rem 0.75rem',
  borderRadius: '0.45rem',
  border: '1px solid var(--color-control)',
  fontSize: '0.85rem',
  outline: 'none',
};
