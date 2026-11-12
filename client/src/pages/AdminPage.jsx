import React, { useState } from 'react';

export default function AdminPage({ bookings = [] }) {
  const [vendors, setVendors] = useState([
    { id: 'vnd_1', name: 'Shree Ram Tent House', area: 'Vaishali Nagar', status: 'Pending' },
    { id: 'vnd_2', name: 'PinkCity Lights & DJ', area: 'Malviya Nagar', status: 'Approved' },
  ]);

  const approveVendor = (id) => {
    setVendors(vendors.map((v) => (v.id === id ? { ...v, status: 'Approved' } : v)));
  };

  return (
    <div>
      <div className="panel-box">
        <h1 style={{ fontSize: '1.4rem', fontWeight: '800' }}>Admin Operations Panel</h1>
        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Jaipur Pilot • Vendor KYC Approvals & Active Escrow Orders</p>
      </div>

      <div className="panel-box">
        <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.75rem' }}>Vendor Approvals</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Business Name</th>
              <th>Jaipur Area</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map((v) => (
              <tr key={v.id}>
                <td><strong>{v.name}</strong></td>
                <td>{v.area}</td>
                <td>{v.status}</td>
                <td>
                  {v.status === 'Pending' ? (
                    <button type="button" onClick={() => approveVendor(v.id)} className="btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}>
                      Approve
                    </button>
                  ) : (
                    <span style={{ color: '#16a34a', fontWeight: '700', fontSize: '0.8rem' }}>Verified</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel-box">
        <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.75rem' }}>All Platform Bookings ({bookings.length})</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Order No</th>
              <th>Customer</th>
              <th>Details</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td><strong>{b.bookingNo}</strong></td>
                <td>{b.customerName}</td>
                <td>{b.title}</td>
                <td>₹{b.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}