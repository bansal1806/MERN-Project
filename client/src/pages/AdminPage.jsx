import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function AdminPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ background: '#0f172a', color: '#fff', padding: '1.5rem', borderRadius: '0.75rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: '700' }}>Platform Admin Overview</h1>
        <p style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Jaipur Pilot Operations & Dispute Resolution Center</p>
      </div>

      <div style={{ background: '#fff', borderRadius: '0.75rem', border: '1px solid #e2e8f0', padding: '1.5rem' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <AlertTriangle color="#f59e0b" size={18} /> Active Deposit Disputes
        </h2>

        <div style={{ border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1rem', background: '#f8fafc' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '0.75rem' }}>
            <div>
              <p style={{ fontWeight: '700', fontSize: '0.875rem' }}>Booking #UR-2026-000089 Claim</p>
              <p style={{ color: '#64748b' }}>Claimed Amount: ₹800 (Minor Floral Frame Damage)</p>
            </div>
            <span style={{ background: '#fef3c7', color: '#92400e', fontWeight: '700', padding: '0.125rem 0.5rem', borderRadius: '0.25rem' }}>Pending Admin Decision</span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button style={{ background: '#059669', color: '#fff', border: 'none', padding: '0.375rem 0.75rem', borderRadius: '0.25rem', fontSize: '0.75rem', fontWeight: '700', cursor: 'pointer' }}>
              Release Full Deposit
            </button>
            <button style={{ background: '#f59e0b', color: '#020617', border: 'none', padding: '0.375rem 0.75rem', borderRadius: '0.25rem', fontSize: '0.75rem', fontWeight: '700', cursor: 'pointer' }}>
              Split Deposit (50/50)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}