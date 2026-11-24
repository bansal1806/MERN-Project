import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, MapPin, ShieldCheck, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';

export default function VendorOnboardingPage() {
  const { user, saveSession } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    businessName: user?.businessName || '',
    category: 'Backdrops & Mandaps',
    phone: '+91 98290 55667',
    area: 'Vaishali Nagar, Jaipur',
    radiusKm: 20,
    pan: '',
    gstin: '',
    upiId: '',
    bankAccount: '',
    ifsc: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await apiFetch('/vendors/apply', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      if (data.user) saveSession(data.user);
      else saveSession({ ...user, role: 'vendor', businessName: form.businessName });
    } catch {
      saveSession({ ...user, role: 'vendor', businessName: form.businessName });
    } finally {
      setSubmitting(false);
      navigate('/vendor');
    }
  };

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto' }}>
      <div className="panel-box">
        <h1 style={{ fontSize: '1.35rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Store size={20} color="#d97706" /> Vendor KYC & Payout Onboarding
        </h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem', marginBottom: '1rem' }}>
          Complete 3 steps to list rentals in Jaipur and receive instant Razorpay Route payouts[cite: 1].
        </p>

        {/* Stepper */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginBottom: '1.25rem' }}>
          {[
            { num: 1, label: '1. Business Profile' },
            { num: 2, label: '2. Service Radius' },
            { num: 3, label: '3. KYC & Bank/UPI' },
          ].map((s) => (
            <div
              key={s.num}
              style={{
                textAlign: 'center',
                padding: '0.45rem',
                borderRadius: '0.4rem',
                fontSize: '0.75rem',
                fontWeight: '700',
                background: step >= s.num ? '#0f172a' : '#f1f5f9',
                color: step >= s.num ? '#f59e0b' : '#64748b',
              }}
            >
              {s.label}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.82rem' }}>
          {step === 1 && (
            <>
              <div>
                <label style={labelStyle}>Registered Shop / Business Name *</label>
                <input
                  required
                  placeholder="e.g. Royal Decorators Jaipur"
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Primary Rental / Service Category *</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={inputStyle}>
                  <option>Backdrops & Mandaps</option>
                  <option>Lighting & Sound</option>
                  <option>Tents & Seating</option>
                  <option>Catering Equipment</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Business Contact Phone *</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <button type="button" onClick={() => setStep(2)} className="btn-primary" style={{ justifyContent: 'center' }}>
                Next: Service Area
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label style={labelStyle}>
                  <MapPin size={13} style={{ display: 'inline', marginRight: '4px' }} />
                  Warehouse / Shop Locality in Jaipur *
                </label>
                <input
                  required
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Maximum Delivery Radius: <strong>{form.radiusKm} km</strong></label>
                <input
                  type="range"
                  min={5}
                  max={40}
                  value={form.radiusKm}
                  onChange={(e) => setForm({ ...form, radiusKm: Number(e.target.value) })}
                  style={{ width: '100%' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'space-between' }}>
                <button type="button" onClick={() => setStep(1)} style={backBtnStyle}>Back</button>
                <button type="button" onClick={() => setStep(3)} className="btn-primary">Next: KYC & Payouts</button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={labelStyle}>Business / Proprietor PAN *</label>
                  <input
                    required
                    placeholder="ABCDE1234F"
                    value={form.pan}
                    onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>GSTIN (Optional)</label>
                  <input
                    placeholder="08AAAAA0000A1Z5"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Settlement UPI ID *</label>
                <input
                  required
                  placeholder="royaldecor@okicici"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  <ShieldCheck size={13} style={{ display: 'inline', marginRight: '4px' }} />
                  Upload Shop License / PAN Card Photo
                </label>
                <input type="file" accept="image/*,.pdf" />
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'space-between', marginTop: '0.4rem' }}>
                <button type="button" onClick={() => setStep(2)} style={backBtnStyle}>Back</button>
                <button type="submit" disabled={submitting} className="btn-primary">
                  <CheckCircle size={15} /> {submitting ? 'Submitting KYC...' : 'Submit & Open Vendor Desk'}
                </button>
              </div>
            </>
          )}
        </form>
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
  fontSize: '0.82rem',
};

const backBtnStyle = {
  padding: '0.55rem 1rem',
  borderRadius: '0.45rem',
  border: '1px solid #cbd5e1',
  background: '#fff',
  fontWeight: '700',
  cursor: 'pointer',
};