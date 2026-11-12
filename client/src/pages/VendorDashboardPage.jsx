import React, { useState } from 'react';
import { Plus, CheckCircle } from 'lucide-react';

export default function VendorDashboardPage({ bookings = [] }) {
  const [myItems, setMyItems] = useState([
    { id: 'v1', title: 'Traditional Floral Backdrop Set', price: 2500, stock: 3 },
    { id: 'v2', title: 'Royal Velvet Maharaja Chairs (Pair)', price: 1800, stock: 5 },
  ]);
  const [newTitle, setNewTitle] = useState('');
  const [newPrice, setNewPrice] = useState('');

  const handleAddItem = (e) => {
    e.preventDefault();
    if (!newTitle || !newPrice) return;
    setMyItems([...myItems, { id: `v_${Date.now()}`, title: newTitle, price: Number(newPrice), stock: 2 }]);
    setNewTitle('');
    setNewPrice('');
  };

  return (
    <div>
      <div className="panel-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: '800' }}>Royal Decorators Jaipur</h1>
          <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Verified Vendor • Service Radius: 20 km • Status: Active</p>
        </div>
        <span style={{ background: '#dcfce7', color: '#166534', padding: '0.3rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: '700' }}>
          KYC VERIFIED
        </span>
      </div>

      <div className="stats-grid">
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>ACTIVE LISTINGS</p>
          <p style={{ fontSize: '1.75rem', fontWeight: '800' }}>{myItems.length}</p>
        </div>
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>ACTIVE BOOKINGS</p>
          <p style={{ fontSize: '1.75rem', fontWeight: '800', color: '#d97706' }}>{bookings.length}</p>
        </div>
        <div className="panel-box" style={{ marginBottom: 0 }}>
          <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>THIS MONTH EARNINGS</p>
          <p style={{ fontSize: '1.75rem', fontWeight: '800', color: '#16a34a' }}>₹24,500</p>
        </div>
      </div>

      <div className="panel-box">
        <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.75rem' }}>Quick Add Inventory Item</h2>
        <form onSubmit={handleAddItem} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Item title (e.g., LED Truss Stand)"
            className="form-input"
            style={{ flex: 2, marginTop: 0 }}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <input
            type="number"
            placeholder="Price / day (₹)"
            className="form-input"
            style={{ flex: 1, marginTop: 0 }}
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
          />
          <button type="submit" className="btn-primary">
            <Plus size={16} /> Add Item
          </button>
        </form>
      </div>

      <div className="panel-box">
        <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.75rem' }}>Incoming Orders</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td><strong>{b.bookingNo}</strong></td>
                <td>{b.customerName}</td>
                <td>{b.title}</td>
                <td>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#16a34a', fontWeight: '700', fontSize: '0.75rem' }}>
                    <CheckCircle size={14} /> {b.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}