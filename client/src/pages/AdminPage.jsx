import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Package,
  Store,
  Settings,
  IndianRupee,
} from 'lucide-react';
import { apiFetch } from '../services/api';

export default function AdminPage({ bookings = [], setBookings }) {
  const [activeTab, setActiveTab] = useState('vendors');

  const [vendors, setVendors] = useState([
    { id: 'vnd_1', name: 'Shree Ram Tent House', area: 'Vaishali Nagar', type: 'Tent & Seating', pan: 'ABCDE1234F', gst: '08AAAAA0000A1Z5', status: 'Pending' },
    { id: 'vnd_2', name: 'PinkCity Lights & DJ', area: 'Malviya Nagar', type: 'Sound & Light', pan: 'FGHIJ5678K', gst: 'Unregistered', status: 'Approved' },
    { id: 'vnd_3', name: 'Jaipur Royal Caterers', area: 'C-Scheme', type: 'Catering', pan: 'KLMNO9012P', gst: '08BBBBB1111B2Z6', status: 'Pending' },
  ]);

  const [pendingListings, setPendingListings] = useState([
    { id: 'pl_1', title: '16x12 ft LED Truss Stage Setup', vendor: 'PinkCity Lights & DJ', price: 7500, deposit: 4000, status: 'pending_review' },
    { id: 'pl_2', title: 'Brass Urli & Diya Entrance Decor Pack', vendor: 'Royal Decorators Jaipur', price: 1200, deposit: 600, status: 'pending_review' },
  ]);

  const [disputes, setDisputes] = useState([
    {
      id: 'dsp_1',
      bookingNo: 'UR-2026-000089',
      vendor: 'Royal Decorators Jaipur',
      customer: 'Ananya Verma',
      reason: 'Minor Floral Frame Damage',
      depositHeld: 1500,
      claimedAmount: 800,
      vendorShare: 500,
      status: 'open',
    },
  ]);

  const [platformSettings, setPlatformSettings] = useState({
    rentalCommission: 12,
    serviceCommission: 8,
    convenienceFeePct: 2,
    protectionFeePct: 5,
    autoCancelHours: 6,
  });
  const [coupons, setCoupons] = useState([
    { code: 'XMAS10', discount: '10% off (up to ₹500)', active: true },
    { code: 'UTSAV200', discount: 'Flat ₹200 off first booking', active: true },
  ]);
  const [newCoupon, setNewCoupon] = useState({ code: '', discount: '' });
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    const loadAdminData = async () => {
      const [vRes, lRes, dRes, bRes] = await Promise.allSettled([
        apiFetch('/admin/vendors'),
        apiFetch('/admin/listings'),
        apiFetch('/admin/disputes'),
        apiFetch('/admin/bookings'),
      ]);

      if (vRes.status === 'fulfilled') {
        const list = Array.isArray(vRes.value) ? vRes.value : vRes.value.vendors || [];
        if (list.length > 0) setVendors(list.map((v) => ({ ...v, id: v._id || v.id })));
      }
      if (lRes.status === 'fulfilled') {
        const list = Array.isArray(lRes.value) ? lRes.value : lRes.value.listings || [];
        if (list.length > 0) {
          setPendingListings(
            list.map((l) => ({
              ...l,
              id: l._id || l.id,
              price: l.pricePerDay ?? l.price,
              deposit: l.depositPerUnit ?? l.deposit,
            }))
          );
        }
      }
      if (dRes.status === 'fulfilled') {
        const list = Array.isArray(dRes.value) ? dRes.value : dRes.value.disputes || [];
        if (list.length > 0) setDisputes(list.map((d) => ({ ...d, id: d._id || d.id })));
      }
      if (bRes.status === 'fulfilled' && setBookings) {
        const list = Array.isArray(bRes.value) ? bRes.value : bRes.value.bookings || [];
        if (list.length > 0) {
          setBookings(
            list.map((b) => ({
              ...b,
              id: b._id || b.id,
              title: b.title || b.items?.map((i) => i.title).join(', ') || 'Rental Order',
              total: b.totalAmount ?? b.total ?? 0,
            }))
          );
        }
      }
    };

    loadAdminData();
  }, [setBookings]);

  const handleVendorStatus = async (id, status) => {
    try {
      await apiFetch(`/admin/vendors/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    } catch {
      // Fallback
    }
    setVendors(vendors.map((v) => (v.id === id ? { ...v, status } : v)));
  };

  const handleListingStatus = async (id, status) => {
    try {
      await apiFetch(`/admin/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    } catch {
      // Fallback
    }
    setPendingListings(pendingListings.map((l) => (l.id === id ? { ...l, status } : l)));
  };

  const resolveDispute = async (id) => {
    const target = disputes.find((d) => d.id === id);
    try {
      await apiFetch(`/admin/disputes/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          vendorShare: target?.vendorShare || 0,
          customerRefund: (target?.depositHeld || 0) - (target?.vendorShare || 0),
        }),
      });
    } catch {
      // Fallback
    }
    setDisputes(disputes.map((d) => (d.id === id ? { ...d, status: 'resolved' } : d)));
  };

  const releasePayout = async (bookingId) => {
    try {
      await apiFetch(`/admin/bookings/${bookingId}/release-payout`, { method: 'POST' });
    } catch {
      // Fallback
    }
    if (!setBookings) return;
    setBookings(bookings.map((b) => (b.id === bookingId ? { ...b, status: 'completed', payoutReleased: true } : b)));
  };

  const handleSaveSettings = async () => {
    try {
      await apiFetch('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(platformSettings),
      });
    } catch {
      // Fallback
    }
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  };

  const handleAddCoupon = async (e) => {
    e.preventDefault();
    if (!newCoupon.code || !newCoupon.discount) return;
    const formatted = { code: newCoupon.code.toUpperCase(), discount: newCoupon.discount, active: true };
    try {
      await apiFetch('/admin/coupons', {
        method: 'POST',
        body: JSON.stringify(formatted),
      });
    } catch {
      // Fallback
    }
    setCoupons([...coupons, formatted]);
    setNewCoupon({ code: '', discount: '' });
  };

  return (
    <div>
      <div className="panel-box" style={{ background: '#0f172a', color: '#fff' }}>
        <h1 style={{ fontSize: '1.45rem', fontWeight: '800' }}>Admin Operations & Trust Center</h1>
        <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.2rem' }}>
          Jaipur Pilot • KYC Verification, Listing Moderation, Escrow Disputes & Fee Controls
        </p>
      </div>

      <div className="stats-grid">
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <p style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700' }}>PILOT GMV (90 DAYS)</p>
          <p style={{ fontSize: '1.6rem', fontWeight: '800' }}>₹1,84,500</p>
        </div>
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <p style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700' }}>PLATFORM NET REVENUE</p>
          <p style={{ fontSize: '1.6rem', fontWeight: '800', color: '#16a34a' }}>₹24,120</p>
        </div>
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <p style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700' }}>OPEN DISPUTES</p>
          <p style={{ fontSize: '1.6rem', fontWeight: '800', color: '#d97706' }}>
            {disputes.filter((d) => d.status === 'open').length}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', marginBottom: '1.25rem' }}>
        {[
          { id: 'vendors', label: 'Vendor KYC Queue', icon: Store },
          { id: 'listings', label: 'Listing Review', icon: Package },
          { id: 'disputes', label: 'Dispute Resolution', icon: AlertTriangle },
          { id: 'bookings', label: `All Bookings & Payouts (${bookings.length})`, icon: IndianRupee },
          { id: 'settings', label: 'Fees & Coupons', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 0.95rem',
                borderRadius: '0.5rem',
                border: active ? 'none' : '1px solid #e2e8f0',
                background: active ? '#0f172a' : '#fff',
                color: active ? '#f59e0b' : '#475569',
                fontWeight: '700',
                fontSize: '0.8rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Icon size={15} /> {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'vendors' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem' }}>Vendor KYC Applications</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>Business Name</th>
                <th>Area & Category</th>
                <th>PAN / GSTIN</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td><strong>{v.name}</strong></td>
                  <td>{v.area} • {v.type}</td>
                  <td>{v.pan} / {v.gst}</td>
                  <td style={{ fontWeight: '700', color: v.status === 'Approved' ? '#16a34a' : v.status === 'Rejected' ? '#dc2626' : '#d97706' }}>
                    {v.status}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button type="button" onClick={() => handleVendorStatus(v.id, 'Approved')} className="btn-primary" style={{ padding: '0.3rem 0.65rem', fontSize: '0.74rem' }}>
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVendorStatus(v.id, 'Rejected')}
                        style={{ background: '#fee2e2', color: '#991b1b', border: 'none', padding: '0.3rem 0.65rem', borderRadius: '0.35rem', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'listings' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem' }}>New Listing Photo & Price Review</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>Listing Title</th>
                <th>Vendor</th>
                <th>Rate / Deposit</th>
                <th>Status</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {pendingListings.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.title}</strong></td>
                  <td>{item.vendor}</td>
                  <td>₹{item.price}/day • Dep ₹{item.deposit}</td>
                  <td style={{ textTransform: 'capitalize', fontWeight: '700', color: item.status === 'active' ? '#16a34a' : item.status === 'rejected' ? '#dc2626' : '#d97706' }}>
                    {item.status.replace('_', ' ')}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button type="button" onClick={() => handleListingStatus(item.id, 'active')} className="btn-primary" style={{ padding: '0.3rem 0.65rem', fontSize: '0.74rem' }}>
                        Publish Live
                      </button>
                      <button
                        type="button"
                        onClick={() => handleListingStatus(item.id, 'rejected')}
                        style={{ background: '#fee2e2', color: '#991b1b', border: 'none', padding: '0.3rem 0.65rem', borderRadius: '0.35rem', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'disputes' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem' }}>Escrow Deposit Disputes</h2>
          {disputes.map((d) => (
            <div key={d.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '1rem', background: '#f8fafc', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: '700', background: '#fef3c7', color: '#92400e', padding: '0.15rem 0.5rem', borderRadius: '0.25rem' }}>
                    {d.bookingNo}
                  </span>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: '700', marginTop: '0.3rem' }}>{d.reason}</h3>
                  <p style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Customer: {d.customer} vs Vendor: {d.vendor} • Deposit Held: <strong>₹{d.depositHeld}</strong> • Claimed: <strong>₹{d.claimedAmount}</strong>
                  </p>
                </div>
                <span style={{ height: 'fit-content', padding: '0.25rem 0.65rem', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: '700', background: d.status === 'resolved' ? '#dcfce7' : '#fee2e2', color: d.status === 'resolved' ? '#166534' : '#991b1b', textTransform: 'uppercase' }}>
                  {d.status}
                </span>
              </div>

              {d.status === 'open' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', fontSize: '0.8rem' }}>
                  <label style={{ fontWeight: '600' }}>
                    Award Vendor Share (₹):{' '}
                    <input
                      type="number"
                      min={0}
                      max={d.depositHeld}
                      value={d.vendorShare}
                      onChange={(e) =>
                        setDisputes(
                          disputes.map((item) =>
                            item.id === d.id ? { ...item, vendorShare: Math.min(d.depositHeld, Math.max(0, Number(e.target.value))) } : item
                          )
                        )
                      }
                      style={{ width: '90px', padding: '0.35rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <span style={{ color: '#475569' }}>
                    Customer Refund: <strong>₹{d.depositHeld - d.vendorShare}</strong>
                  </span>
                  <button type="button" onClick={() => resolveDispute(d.id)} className="btn-primary" style={{ fontSize: '0.78rem', padding: '0.4rem 0.85rem' }}>
                    Execute Deposit Split
                  </button>
                </div>
              ) : (
                <p style={{ fontSize: '0.8rem', color: '#166534', fontWeight: '700' }}>
                  ✓ Resolved: ₹{d.vendorShare} released to vendor, ₹{d.depositHeld - d.vendorShare} refunded to customer.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'bookings' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem' }}>All Platform Bookings & Escrow Releases</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>Order No</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Escrow Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.bookingNo}</strong></td>
                  <td>{b.customerName}</td>
                  <td>{b.title}</td>
                  <td>₹{b.total}</td>
                  <td style={{ textTransform: 'uppercase', fontWeight: '700', fontSize: '0.74rem' }}>{b.status}</td>
                  <td>
                    {b.payoutReleased || b.status === 'completed' ? (
                      <span style={{ color: '#16a34a', fontWeight: '700', fontSize: '0.78rem' }}>Payout Released</span>
                    ) : (
                      <button type="button" onClick={() => releasePayout(b.id)} className="btn-dark" style={{ padding: '0.35rem 0.65rem', fontSize: '0.74rem' }}>
                        Release Payout
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'settings' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
          <div className="panel-box">
            <h2 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.75rem' }}>Platform Commission & Fee Rules</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.82rem' }}>
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Rental Commission (%)</span>
                <input
                  type="number"
                  value={platformSettings.rentalCommission}
                  onChange={(e) => setPlatformSettings({ ...platformSettings, rentalCommission: Number(e.target.value) })}
                  style={{ width: '80px', padding: '0.4rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }}
                />
              </label>
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Service Commission (%)</span>
                <input
                  type="number"
                  value={platformSettings.serviceCommission}
                  onChange={(e) => setPlatformSettings({ ...platformSettings, serviceCommission: Number(e.target.value) })}
                  style={{ width: '80px', padding: '0.4rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }}
                />
              </label>
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Damage Protection Fee (%)</span>
                <input
                  type="number"
                  value={platformSettings.protectionFeePct}
                  onChange={(e) => setPlatformSettings({ ...platformSettings, protectionFeePct: Number(e.target.value) })}
                  style={{ width: '80px', padding: '0.4rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }}
                />
              </label>
              <button
                type="button"
                onClick={handleSaveSettings}
                className="btn-primary"
                style={{ justifyContent: 'center', marginTop: '0.4rem' }}
              >
                {settingsSaved ? '✓ Settings Saved' : 'Save Platform Rules'}
              </button>
            </div>
          </div>

          <div className="panel-box">
            <h2 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '0.75rem' }}>Promo Coupons</h2>
            <form onSubmit={handleAddCoupon} style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.85rem' }}>
              <input
                placeholder="Code (e.g. DIWALI15)"
                value={newCoupon.code}
                onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                style={{ width: '125px', padding: '0.45rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <input
                placeholder="Offer description"
                value={newCoupon.discount}
                onChange={(e) => setNewCoupon({ ...newCoupon, discount: e.target.value })}
                style={{ flex: 1, padding: '0.45rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <button type="submit" className="btn-dark" style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem' }}>Add</button>
            </form>

            {coupons.map((c) => (
              <div key={c.code} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.55rem 0', borderBottom: '1px solid #f1f5f9', fontSize: '0.8rem' }}>
                <span><strong>{c.code}</strong> — {c.discount}</span>
                <span style={{ color: '#16a34a', fontWeight: '700' }}>Active</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}