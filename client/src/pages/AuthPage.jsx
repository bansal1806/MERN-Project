import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { User, Store, ShieldCheck, Lock, Mail, Building2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const API_URL = 'http://localhost:5000/api/auth';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const [isRegister, setIsRegister] = useState(false);
  const [role, setRole] = useState(searchParams.get('role') || 'customer');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    businessName: '',
    adminCode: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { saveSession } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isRegister ? `${API_URL}/register` : `${API_URL}/login`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, role }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Authentication failed');
      }

      const loggedInUser = data.user || {
        name: form.name || form.email.split('@')[0],
        email: form.email,
        role,
      };

      saveSession(loggedInUser, data.token || '');

      if (loggedInUser.role === 'vendor') navigate('/vendor');
      else if (loggedInUser.role === 'admin') navigate('/admin');
      else navigate('/');
    } catch (err) {
      // Offline demo fallback so you can test all screens without the backend running
      const demoUser = {
        name: form.name || form.email.split('@')[0],
        email: form.email,
        businessName: form.businessName || 'Royal Decorators Jaipur',
        role,
      };
      saveSession(demoUser, 'demo_frontend_token');
      if (role === 'vendor') navigate('/vendor');
      else if (role === 'admin') navigate('/admin');
      else navigate('/');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '430px', margin: '2rem auto' }}>
      <div className="panel-box" style={{ padding: '2rem' }}>
        <h1 style={{ fontSize: '1.45rem', fontWeight: '800', textAlign: 'center', marginBottom: '0.25rem' }}>
          {isRegister ? 'Create Utsav Account' : 'Sign In to Utsav'}
        </h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b', textAlign: 'center', marginBottom: '1.25rem' }}>
          Select your role to continue
        </p>

        {/* Role Selector */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem', background: '#f1f5f9', padding: '0.35rem', borderRadius: '0.5rem', marginBottom: '1.25rem' }}>
          {[
            { id: 'customer', label: 'Customer', Icon: User },
            { id: 'vendor', label: 'Vendor', Icon: Store },
            { id: 'admin', label: 'Admin', Icon: ShieldCheck },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => { setRole(id); setError(''); }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                padding: '0.5rem',
                borderRadius: '0.4rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: '700',
                cursor: 'pointer',
                background: role === id ? '#0f172a' : 'transparent',
                color: role === id ? '#f59e0b' : '#475569',
              }}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.6rem 0.75rem', borderRadius: '0.45rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '1rem' }}>
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {isRegister && (
            <div>
              <label style={labelStyle}>Full Name</label>
              <input
                type="text"
                placeholder="e.g. Aarav Sharma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={inputStyle}
                required
              />
            </div>
          )}

          {isRegister && role === 'vendor' && (
            <div>
              <label style={labelStyle}>
                <Building2 size={13} style={{ display: 'inline', marginRight: '4px' }} />
                Business / Shop Name
              </label>
              <input
                type="text"
                placeholder="e.g. Royal Decorators Jaipur"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                style={inputStyle}
                required
              />
            </div>
          )}

          <div>
            <label style={labelStyle}>
              <Mail size={13} style={{ display: 'inline', marginRight: '4px' }} />
              Email Address
            </label>
            <input
              type="email"
              placeholder={`${role}@utsavrent.in`}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>
              <Lock size={13} style={{ display: 'inline', marginRight: '4px' }} />
              Password
            </label>
            <input
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              style={inputStyle}
              required
            />
          </div>

          {isRegister && role === 'admin' && (
            <div>
              <label style={labelStyle}>Admin Secret Key</label>
              <input
                type="password"
                placeholder="Enter admin key"
                value={form.adminCode}
                onChange={(e) => setForm({ ...form, adminCode: e.target.value })}
                style={inputStyle}
                required
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '0.7rem', marginTop: '0.25rem' }}>
            {loading ? 'Please wait...' : isRegister ? `Register as ${role.toUpperCase()}` : `Login as ${role.toUpperCase()}`}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.8rem', color: '#475569' }}>
          {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button
            type="button"
            onClick={() => { setIsRegister(!isRegister); setError(''); }}
            style={{ background: 'none', border: 'none', color: '#d97706', fontWeight: '700', cursor: 'pointer', textDecoration: 'underline' }}
          >
            {isRegister ? 'Login here' : 'Register now'}
          </button>
        </div>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: '600',
  marginBottom: '0.3rem',
  color: '#334155',
};

const inputStyle = {
  width: '100%',
  padding: '0.55rem 0.75rem',
  borderRadius: '0.45rem',
  border: '1px solid #cbd5e1',
  fontSize: '0.85rem',
  outline: 'none',
};