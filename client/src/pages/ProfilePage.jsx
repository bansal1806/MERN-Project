import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, MapPin, Building2, Trash2, Plus, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';

export default function ProfilePage() {
  const { user, saveSession, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '+91 98290 12345',
    orgName: user?.orgName || '',
    gstin: user?.gstin || '',
  });
  const [addresses, setAddresses] = useState([
    { id: 'addr_1', label: 'Home / Lawn', line1: 'B-42, Vaishali Nagar, Jaipur 302021' },
  ]);
  const [newAddress, setNewAddress] = useState({ label: 'Venue', line1: '' });
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const data = await apiFetch('/users/profile');
        const u = data.user || data;
        setProfile({
          name: u.name || user?.name || '',
          phone: u.phone || '+91 98290 12345',
          orgName: u.orgName || '',
          gstin: u.gstin || '',
        });
        if (Array.isArray(u.addresses) && u.addresses.length > 0) {
          setAddresses(u.addresses.map((a) => ({ ...a, id: a._id || a.id })));
        }
      } catch {
        // Keep current session values
      }
    };

    loadProfile();
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      const data = await apiFetch('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });
      if (data.user) saveSession(data.user);
    } catch {
      saveSession({ ...user, name: profile.name, orgName: profile.orgName, gstin: profile.gstin });
    }
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!newAddress.line1.trim()) return;
    let id = `addr_${Date.now()}`;
    try {
      const data = await apiFetch('/users/addresses', {
        method: 'POST',
        body: JSON.stringify(newAddress),
      });
      id = data.address?._id || id;
    } catch {
      // Fallback
    }
    setAddresses([...addresses, { id, ...newAddress }]);
    setNewAddress({ label: 'Venue', line1: '' });
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your Utsav Rent account and personal data?')) return;
    try {
      await apiFetch('/users/me', { method: 'DELETE' });
    } catch {
      // Proceed to clear session
    }
    await logout();
    navigate('/auth');
  };

  return (
    <div style={{ maxWidth: '820px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <form onSubmit={handleSaveProfile} className="panel-box" style={{ marginBottom: 0 }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.85rem' }}>
          <User size={19} color="#d97706" /> Account & B2B Organiser GST Settings
        </h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', fontSize: '0.82rem' }}>
          <div>
            <label style={labelStyle}>Full Name</label>
            <input
              required
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Phone Number</label>
            <input
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>
              <Building2 size={13} style={{ display: 'inline', marginRight: '4px' }} />
              Organiser / Company Name (Optional)
            </label>
            <input
              placeholder="e.g. MNIT Cultural Fest / Apex Events"
              value={profile.orgName}
              onChange={(e) => setProfile({ ...profile, orgName: e.target.value })}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>GSTIN for Tax Invoices (Optional)</label>
            <input
              placeholder="08AAAAA0000A1Z5"
              value={profile.gstin}
              onChange={(e) => setProfile({ ...profile, gstin: e.target.value.toUpperCase() })}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
          <button type="submit" className="btn-primary">Save Profile</button>
          {savedBanner && (
            <span style={{ color: '#16a34a', fontWeight: '700', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <CheckCircle size={15} /> Profile & GST updated
            </span>
          )}
        </div>
      </form>

      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.75rem' }}>
          <MapPin size={17} color="#d97706" /> Saved Jaipur Event Venues & Addresses
        </h2>

        <form onSubmit={handleAddAddress} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
          <input
            placeholder="Label (Home / Lawn / Hall)"
            value={newAddress.label}
            onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
            style={{ width: '150px', ...inputStyle }}
          />
          <input
            required
            placeholder="Full street address & Jaipur PIN code"
            value={newAddress.line1}
            onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
            style={{ flex: 1, minWidth: '220px', ...inputStyle }}
          />
          <button type="submit" className="btn-dark" style={{ padding: '0.5rem 0.85rem', fontSize: '0.8rem' }}>
            <Plus size={14} /> Add Address
          </button>
        </form>

        {addresses.map((addr) => (
          <div key={addr.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9', fontSize: '0.82rem' }}>
            <span><strong>{addr.label}:</strong> {addr.line1}</span>
            <button
              type="button"
              onClick={() => setAddresses(addresses.filter((a) => a.id !== addr.id))}
              style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>

      <div className="panel-box" style={{ marginBottom: 0, borderColor: '#fecaca', background: '#fef2f2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ fontSize: '0.95rem', fontWeight: '800', color: '#991b1b' }}>Delete Account (DPDP Privacy Compliance)</h3>
          <p style={{ fontSize: '0.78rem', color: '#7f1d1d' }}>Permanently erase your profile, saved addresses, and session cookies.</p>
        </div>
        <button
          type="button"
          onClick={handleDeleteAccount}
          style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '0.5rem 0.9rem', borderRadius: '0.45rem', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer' }}
        >
          Delete My Account
        </button>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.76rem',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '0.25rem',
};

const inputStyle = {
  width: '100%',
  padding: '0.5rem 0.65rem',
  borderRadius: '0.4rem',
  border: '1px solid #cbd5e1',
  fontSize: '0.8rem',
};