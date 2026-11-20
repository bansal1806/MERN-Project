import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, MapPin, FileCheck, CreditCard, CheckCircle, ArrowRight, ArrowLeft } from 'lucide-react';

export default function VendorOnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);

  const [form, setForm] = useState({
    businessName: '',
    vendorType: 'decor',
    description: '',
    area: 'Vaishali Nagar, Jaipur',
    serviceRadiusKm: 20,
    panNumber: '',
    gstin: '',
    idFileName: '',
    shopPhotoName: '',
    upiId: '',
    bankAccount: '',
    ifsc: '',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
    setTimeout(() => navigate('/vendor'), 1800);
  };

  if (submitted) {
    return (
      <div className="panel-box" style={{ maxWidth: '520px', margin: '2rem auto', textAlign: 'center', padding: '2.5rem' }}>
        <CheckCircle size={48} color="#16a34a" style={{ margin: '0 auto 1rem' }} />
        <h2 style={{ fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.5rem' }}>KYC Application Submitted!</h2>
        <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
          Our Jaipur operations team verifies vendor KYC within 48 hours. Redirecting to your Vendor Desk...
        </p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto' }}>
      <div className="panel-box">
        <h1 style={{ fontSize: '1.35rem', fontWeight: '800' }}>Become a Verified Utsav Rent Vendor</h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '1.25rem' }}>
          Complete 3 quick steps to list your event inventory and receive direct payouts.
        </p>

        {/* Step Indicator */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '1.5rem' }}>
          {[
            { num: 1, label: 'Business & Area' },
            { num: 2, label: 'KYC Documents' },
            { num: 3, label: 'Bank / UPI Payouts' },
          ].map((s) => (
            <div
              key={s.num}
              style={{
                padding: '0.5rem',
                borderRadius: '0.4rem',
                textAlign: 'center',
                fontSize: '0.75rem',
                fontWeight: '700',
                background: step >= s.num ? '#f59e0b' : '#f1f5f9',
                color: step >= s.num ? '#0f172a' : '#64748b',
              }}
            >
              Step {s.num}: {s.label}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', fontSize: '0.85rem' }}>
          {step === 1 && (
            <>
              <div>
                <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Business / Shop Name *</label>
                <input
                  required
                  placeholder="e.g., Shree Ram Tent & Decor House"
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Primary Category *</label>
                  <select
                    value={form.vendorType}
                    onChange={(e) => setForm({ ...form, vendorType: e.target.value })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  >
                    <option value="decor">Decor & Backdrops</option>
                    <option value="tent">Tent House & Seating</option>
                    <option value="sound_light">Sound & Lighting</option>
                    <option value="catering">Catering & Equipment</option>
                    <option value="decorator">Event Decorator</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Delivery Radius (km)</label>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    value={form.serviceRadiusKm}
                    onChange={(e) => setForm({ ...form, serviceRadiusKm: Number(e.target.value) })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Warehouse / Shop Address in Jaipur *</label>
                <input
                  required
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>

              <button type="button" onClick={() => setStep(2)} className="btn-primary" style={{ justifyContent: 'center', marginTop: '0.5rem' }}>
                Next: KYC Verification <ArrowRight size={16} />
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Owner / Business PAN *</label>
                  <input
                    required
                    placeholder="ABCDE1234F"
                    value={form.panNumber}
                    onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>GSTIN (Optional)</label>
                  <input
                    placeholder="08AAAAA0000A1Z5"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>

              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '0.5rem', border: '1px dashed #cbd5e1' }}>
                <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.35rem' }}>Upload Government ID Proof *</label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  required
                  onChange={(e) => setForm({ ...form, idFileName: e.target.files[0]?.name || '' })}
                />
              </div>

              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '0.5rem', border: '1px dashed #cbd5e1' }}>
                <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.35rem' }}>Upload Shop / Warehouse Front Photo *</label>
                <input
                  type="file"
                  accept="image/*"
                  required
                  onChange={(e) => setForm({ ...form, shopPhotoName: e.target.files[0]?.name || '' })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setStep(1)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                  <ArrowLeft size={15} /> Back
                </button>
                <button type="button" onClick={() => setStep(3)} className="btn-primary">
                  Next: Payout Details <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Business UPI ID (for Instant Route Payouts) *</label>
                <input
                  required
                  placeholder="royaldecor@okicici"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>Bank Account Number</label>
                  <input
                    placeholder="XXXXXXXX1234"
                    value={form.bankAccount}
                    onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: '600', display: 'block', marginBottom: '0.25rem' }}>IFSC Code</label>
                  <input
                    placeholder="ICIC0000012"
                    value={form.ifsc}
                    onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.75rem' }}>
                <button type="button" onClick={() => setStep(2)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                  <ArrowLeft size={15} /> Back
                </button>
                <button type="submit" className="btn-primary">
                  <FileCheck size={16} /> Submit KYC for Approval
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}