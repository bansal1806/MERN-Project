import React from 'react';
import { CheckCircle, Plus } from 'lucide-react';

export default function VendorDashboardPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: '700' }}>Royal Decorators Jaipur</h1>
          <p style={{ fontSize: '0.75rem', color: '#64748b' }}>Verified Vendor • Service Radius: 20 km • Payout Status: Active</p>
        </div>
        <button className="btn-primary">
          <Plus size={16} /> Add New Listing
        </button>
      </div>

      <div style={{ background: '#fff', borderRadius: '0.75rem', border: '1px solid #e2e8f0', padding: '1.5rem' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: '700', marginBottom: '1rem' }}>Order Pipeline & Photo Check-in</h2>
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1rem', background: '#f8fafc' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '0.75rem' }}>
            <div>
              <span style={{ fontSize: '0.75rem', background: '#fef3c7', color: '#b45309', padding: '0.125rem 0.5rem', borderRadius: '0.25rem', fontWeight: '700' }}>UR-2026-000123</span>
              <h3 style={{ fontSize: '0.875rem', fontWeight: '700', marginTop: '0.25rem' }}>Traditional Floral Backdrop Set</h3>
              <p style={{ fontSize: '0.75rem', color: '#64748b' }}>Customer: Priya Sharma • Dates: 24 Dec - 26 Dec</p>
            </div>
            <span style={{ background: '#d1fae5', color: '#065f46', fontSize: '0.75rem', fontWeight: '700', padding: '0.25rem 0.75rem', borderRadius: '9999px', height: 'fit-content' }}>DELIVERED</span>
          </div>

          <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
            <p style={{ fontSize: '0.75rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.375rem', marginBottom: '0.5rem' }}>
              <CheckCircle size={14} color="#10b981" /> Delivery Photos Uploaded
            </p>
            <img src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=300&q=80" alt="Delivery Check" style={{ width: '64px', height: '64px', borderRadius: '0.25rem', objectFit: 'cover', border: '1px solid #e2e8f0' }} />
          </div>
        </div>
      </div>
    </div>
  );
}