import React, { useState } from 'react';
import { MapPin, Building2, Plus, Trash2, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, logout } = useAuth();

  const [addresses, setAddresses] = useState([
    { id: 'addr_1', label: 'Home (Vaishali Nagar)', line1: 'B-42, Amrapali Marg, Vaishali Nagar, Jaipur', pincode: '302021' },
  ]);
  const [newAddr, setNewAddr] = useState({ label: '', line1: '', pincode: '' });

  const [orgProfile, setOrgProfile] = useState({
    orgName: '',
    orgType: 'college',
    gstin: '',
    billingAddress: '',
  });
  const [orgSaved, setOrgSaved] = useState(false);

  const handleAddAddress = (e) => {
    e.preventDefault();
    if (!newAddr.label || !newAddr.line1) return;
    setAddresses([...addresses, { id: `addr_${Date.now()}`, ...newAddr }]);
    setNewAddr({ label: '', line1: '', pincode: '' });
  };

  const handleSaveOrg = (e) => {
    e.preventDefault();
    setOrgSaved(true);
    setTimeout(() => setOrgSaved(false), 2000);
  };

  return (
    <div style={{ maxWidth: '850px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h1 style={{ fontSize: '1.35rem', fontWeight: '800' }}>{user?.name || 'Customer'} — Account & Event Profile</h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Email: {user?.email || 'priya@utsavrent.in'} • Role: {user?.role || 'customer'}</p>
      </div>

      {/* Saved Event Venues / Addresses */}
      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <MapPin size={17} color="#d97706" /> Saved Jaipur Event Venues
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
          {addresses.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 0.85rem', background: '#f8fafc', borderRadius: '0.45rem', border: '1px solid #e2e8f0', fontSize: '0.82rem' }}>
              <div>
                <strong>{a.label}</strong>
                <p style={{ color: '#475569', fontSize: '0.78rem' }}>{a.line1} — {a.pincode}</p>
              </div>
              <button type="button" onClick={() => setAddresses(addresses.filter((x) => x.id !== a.id))} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer' }}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAddress} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 100px auto', gap: '0.5rem', fontSize: '0.8rem' }}>
          <input required placeholder="Label (e.g. Society Hall)" value={newAddr.label} onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })} style={{ padding: '0.45rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
          <input required placeholder="Street / Area in Jaipur" value={newAddr.line1} onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })} style={{ padding: '0.45rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
          <input required placeholder="Pincode" value={newAddr.pincode} onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })} style={{ padding: '0.45rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
          <button type="submit" className="btn-dark" style={{ padding: '0.45rem 0.85rem' }}><Plus size={14} /> Add</button>
        </form>
      </div>

      {/* B2B Organiser GST Registration */}
      <div className="panel-box" style={{ marginBottom: 0 }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Building2 size={17} color="#d97706" /> Organiser / B2B GST Profile (For Tax Invoices)
        </h2>
        <p style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '0.85rem' }}>
          Register your college fest committee, housing society, or event agency to unlock bulk pricing and GST invoices.
        </p>

        <form onSubmit={handleSaveOrg} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.82rem' }}>
          <input required placeholder="Organisation / College Name" value={orgProfile.orgName} onChange={(e) => setOrgProfile({ ...orgProfile, orgName: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
          <select value={orgProfile.orgType} onChange={(e) => setOrgProfile({ ...orgProfile, orgType: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
            <option value="college">College Fest Committee</option>
            <option value="society">Housing Society</option>
            <option value="planner">Freelance Event Planner</option>
            <option value="company">Corporate / Office</option>
          </select>
          <input placeholder="GSTIN (e.g. 08AAAAA0000A1Z5)" value={orgProfile.gstin} onChange={(e) => setOrgProfile({ ...orgProfile, gstin: e.target.value.toUpperCase() })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
          <input placeholder="Registered Billing Address" value={orgProfile.billingAddress} onChange={(e) => setOrgProfile({ ...orgProfile, billingAddress: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
          <button type="submit" className="btn-primary" style={{ gridColumn: 'span 2', justifyContent: 'center' }}>
            {orgSaved ? <><CheckCircle size={15} /> Organiser Profile Saved!</> : 'Save B2B Organiser Details'}
          </button>
        </form>
      </div>

      {/* DPDP Privacy / Account Deletion */}
      <div className="panel-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderColor: '#fecaca' }}>
        <div>
          <h3 style={{ fontSize: '0.9rem', fontWeight: '700', color: '#991b1b' }}>Delete Account (DPDP Act 2023)</h3>
          <p style={{ fontSize: '0.75rem', color: '#64748b' }}>Permanently deactivate your profile once all active escrow bookings are settled.</p>
        </div>
        <button
          type="button"
          onClick={() => { alert('Account deletion request submitted.'); logout(); }}
          style={{ background: '#fee2e2', color: '#991b1b', border: 'none', padding: '0.45rem 0.85rem', borderRadius: '0.4rem', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer' }}
        >
          Request Deletion
        </button>
      </div>
    </div>
  );
}