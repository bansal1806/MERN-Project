import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  CheckCircle,
  XCircle,
  Camera,
  Calendar,
  FileText,
  IndianRupee,
  Package,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function VendorDashboardPage({ bookings = [], setBookings }) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('orders');

  const [myItems, setMyItems] = useState([
    { id: 'v1', title: 'Traditional Marigold & Rose Backdrop Set', category: 'Backdrops & Mandaps', type: 'rental', price: 2500, deposit: 1500, stock: 3, status: 'active' },
    { id: 'v2', title: 'Royal Velvet Maharaja Chairs (Pair)', category: 'Tents & Seating', type: 'rental', price: 1800, deposit: 1000, stock: 5, status: 'active' },
  ]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newItem, setNewItem] = useState({
    title: '',
    category: 'Backdrops & Mandaps',
    type: 'rental',
    price: '',
    deposit: '',
    stock: 2,
    deliveryFee: 300,
    setupFee: 500,
  });

  const [blockedDates, setBlockedDates] = useState([
    { id: 'blk_1', listingTitle: 'Traditional Marigold & Rose Backdrop Set', date: '2026-12-31', reason: 'Offline wedding booking' },
  ]);
  const [blockForm, setBlockForm] = useState({ listingTitle: 'Traditional Marigold & Rose Backdrop Set', date: '', reason: '' });

  const [openLeads, setOpenLeads] = useState([
    { id: 'lead_1', eventType: 'Housing Society Lohri Celebration', date: '2027-01-13', guests: 150, budget: '₹12,000', area: 'Malviya Nagar', quotedAmount: '', sent: false },
    { id: 'lead_2', eventType: 'Birthday Backdrop & Balloon Arch', date: '2026-12-29', guests: 40, budget: '₹4,500', area: 'C-Scheme', quotedAmount: '', sent: false },
  ]);

  const [handoverModal, setHandoverModal] = useState(null);
  const [returnCondition, setReturnCondition] = useState('good');
  const [damageClaim, setDamageClaim] = useState('');
  const [photoCount, setPhotoCount] = useState(3);

  useEffect(() => {
    const loadVendorData = async () => {
      try {
        const [listingsRes, ordersRes] = await Promise.allSettled([
          apiFetch('/listings/vendor/me'),
          apiFetch('/bookings/vendor'),
        ]);

        if (listingsRes.status === 'fulfilled') {
          const rawListings = Array.isArray(listingsRes.value) ? listingsRes.value : listingsRes.value.listings || [];
          if (rawListings.length > 0) {
            setMyItems(
              rawListings.map((it) => ({
                ...it,
                id: it._id || it.id,
                price: it.pricePerDay ?? it.price,
                deposit: it.depositPerUnit ?? it.deposit ?? 0,
                stock: it.quantity ?? it.stock ?? 1,
              }))
            );
          }
        }

        if (ordersRes.status === 'fulfilled' && setBookings) {
          const rawOrders = Array.isArray(ordersRes.value) ? ordersRes.value : ordersRes.value.bookings || [];
          if (rawOrders.length > 0) {
            setBookings(
              rawOrders.map((b) => ({
                ...b,
                id: b._id || b.id,
                title: b.title || b.items?.map((i) => i.title).join(', ') || 'Rental Order',
                dates: b.dates || (b.startDate && b.endDate ? `${b.startDate.slice(0, 10)} to ${b.endDate.slice(0, 10)}` : 'Scheduled'),
                total: b.totalAmount ?? b.total ?? 0,
              }))
            );
          }
        }
      } catch {
        // Fallback to local state
      }
    };

    loadVendorData();
  }, [setBookings]);

  const handleAddListing = async (e) => {
    e.preventDefault();
    const payload = {
      title: newItem.title,
      category: newItem.category,
      type: newItem.type,
      pricePerDay: Number(newItem.price),
      depositPerUnit: Number(newItem.deposit || 0),
      quantity: Number(newItem.stock),
      deliveryFee: Number(newItem.deliveryFee),
      setupFee: Number(newItem.setupFee),
    };

    let savedId = `v_${Date.now()}`;
    try {
      const data = await apiFetch('/listings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      savedId = data.listing?._id || data._id || savedId;
    } catch {
      // Fallback to local state
    }

    setMyItems([
      {
        id: savedId,
        title: newItem.title,
        category: newItem.category,
        type: newItem.type,
        price: Number(newItem.price),
        deposit: Number(newItem.deposit || 0),
        stock: Number(newItem.stock),
        status: 'pending_review',
      },
      ...myItems,
    ]);
    setShowAddForm(false);
    setNewItem({ title: '', category: 'Backdrops & Mandaps', type: 'rental', price: '', deposit: '', stock: 2, deliveryFee: 300, setupFee: 500 });
  };

  const toggleListingStatus = async (id) => {
    const target = myItems.find((it) => it.id === id);
    const nextStatus = target?.status === 'active' ? 'paused' : 'active';
    try {
      await apiFetch(`/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
    } catch {
      // Fallback
    }
    setMyItems(myItems.map((it) => (it.id === id ? { ...it, status: nextStatus } : it)));
  };

  const handleBlockDate = async (e) => {
    e.preventDefault();
    if (!blockForm.date) return;
    try {
      await apiFetch('/vendors/availability', {
        method: 'POST',
        body: JSON.stringify(blockForm),
      });
    } catch {
      // Fallback
    }
    setBlockedDates([{ id: `blk_${Date.now()}`, ...blockForm }, ...blockedDates]);
    setBlockForm({ ...blockForm, date: '', reason: '' });
  };

  const updateOrderStatus = async (id, nextStatus, extra = {}) => {
    try {
      await apiFetch(`/bookings/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, ...extra }),
      });
    } catch {
      // Fallback
    }
    if (!setBookings) return;
    setBookings(bookings.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)));
  };

  const submitHandover = async (e) => {
    e.preventDefault();
    if (!handoverModal) return;
    const nextStatus =
      handoverModal.stage === 'deliver'
        ? 'delivered'
        : returnCondition === 'damaged'
        ? 'disputed'
        : 'returned';
    await updateOrderStatus(handoverModal.bookingId, nextStatus, {
      stage: handoverModal.stage,
      returnCondition,
      damageClaim: Number(damageClaim || 0),
    });
    setHandoverModal(null);
    setReturnCondition('good');
    setDamageClaim('');
  };

  const sendLeadQuote = async (leadId) => {
    const lead = openLeads.find((l) => l.id === leadId);
    if (!lead?.quotedAmount) return;
    try {
      await apiFetch(`/quotes/${leadId}/bid`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(lead.quotedAmount) }),
      });
    } catch {
      // Fallback
    }
    setOpenLeads(openLeads.map((l) => (l.id === leadId ? { ...l, sent: true } : l)));
  };

  return (
    <div>
      <div className="panel-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ fontSize: '1.35rem', fontWeight: '800' }}>{user?.businessName || 'Royal Decorators Jaipur'}</h1>
            <span style={{ background: '#dcfce7', color: '#166534', padding: '0.2rem 0.6rem', borderRadius: '9999px', fontSize: '0.7rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <ShieldCheck size={13} /> KYC VERIFIED
            </span>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
            Service Radius: 20 km • Commission Tier: Free (12%) • Razorpay Route Active
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Link to="/vendor/onboarding" style={{ padding: '0.5rem 0.85rem', borderRadius: '0.45rem', border: '1px solid #cbd5e1', textDecoration: 'none', color: '#334155', fontSize: '0.78rem', fontWeight: '700' }}>
            Update KYC / Bank
          </Link>
          <button type="button" onClick={() => { setActiveTab('listings'); setShowAddForm(true); }} className="btn-primary" style={{ fontSize: '0.78rem' }}>
            <Plus size={15} /> Add Listing
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', marginBottom: '1.25rem' }}>
        {[
          { id: 'orders', label: `Orders & Handovers (${bookings.length})`, icon: CheckCircle },
          { id: 'listings', label: `My Listings (${myItems.length})`, icon: Package },
          { id: 'calendar', label: 'Stock Calendar', icon: Calendar },
          { id: 'quotes', label: `Open Quotes (${openLeads.length})`, icon: FileText },
          { id: 'earnings', label: 'Earnings & Payouts', icon: IndianRupee },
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

      {activeTab === 'orders' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem' }}>Order Pipeline & Photo Handover</h2>
          {bookings.map((b) => {
            const st = (b.status || 'confirmed').toLowerCase();
            return (
              <div key={b.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '1rem', marginBottom: '0.85rem', background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', fontWeight: '700', background: '#fef3c7', color: '#92400e', padding: '0.15rem 0.45rem', borderRadius: '0.25rem' }}>
                      {b.bookingNo}
                    </span>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: '700', marginTop: '0.25rem' }}>{b.title}</h3>
                    <p style={{ fontSize: '0.78rem', color: '#64748b' }}>Customer: {b.customerName} • Dates: {b.dates} • Order Value: ₹{b.total}</p>
                  </div>
                  <span style={{ height: 'fit-content', padding: '0.25rem 0.65rem', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', background: '#e0f2fe', color: '#0369a1' }}>
                    {st.replace('_', ' ')}
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {st === 'pending_vendor' && (
                    <>
                      <button type="button" onClick={() => updateOrderStatus(b.id, 'confirmed')} className="btn-primary" style={{ fontSize: '0.78rem' }}>
                        <CheckCircle size={14} /> Accept Order
                      </button>
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(b.id, 'cancelled')}
                        style={{ background: '#fee2e2', color: '#991b1b', border: 'none', padding: '0.45rem 0.85rem', borderRadius: '0.4rem', fontSize: '0.78rem', fontWeight: '700', cursor: 'pointer' }}
                      >
                        <XCircle size={14} /> Reject Request
                      </button>
                    </>
                  )}

                  {st === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => setHandoverModal({ bookingId: b.id, stage: 'deliver' })}
                      className="btn-primary"
                      style={{ fontSize: '0.78rem' }}
                    >
                      <Camera size={14} /> Upload Delivery Photos (Min 3)
                    </button>
                  )}

                  {st === 'delivered' && (
                    <button
                      type="button"
                      onClick={() => setHandoverModal({ bookingId: b.id, stage: 'return' })}
                      className="btn-dark"
                      style={{ fontSize: '0.78rem', padding: '0.45rem 0.85rem' }}
                    >
                      <Camera size={14} /> Upload Return Photos & Inspect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'listings' && (
        <div className="panel-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: '800' }}>Inventory & Service Catalogue</h2>
            <button type="button" onClick={() => setShowAddForm(!showAddForm)} className="btn-primary" style={{ fontSize: '0.78rem' }}>
              <Plus size={15} /> {showAddForm ? 'Close Form' : 'New Listing'}
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleAddListing} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0', marginBottom: '1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', fontSize: '0.8rem' }}>
              <input required placeholder="Listing Title *" value={newItem.title} onChange={(e) => setNewItem({ ...newItem, title: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
              <select value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }}>
                <option>Backdrops & Mandaps</option>
                <option>Lighting & Sound</option>
                <option>Tents & Seating</option>
                <option>Catering Equipment</option>
              </select>
              <input required type="number" placeholder="Price / Day (₹) *" value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
              <input required type="number" placeholder="Security Deposit (₹) *" value={newItem.deposit} onChange={(e) => setNewItem({ ...newItem, deposit: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
              <input required type="number" min={1} placeholder="Total Stock Qty" value={newItem.stock} onChange={(e) => setNewItem({ ...newItem, stock: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1' }} />
              <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }}>Save & Submit for Review</button>
            </form>
          )}

          <table className="data-table">
            <thead>
              <tr>
                <th>Item Title</th>
                <th>Category</th>
                <th>Rate / Deposit</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {myItems.map((it) => (
                <tr key={it.id}>
                  <td><strong>{it.title}</strong></td>
                  <td>{it.category}</td>
                  <td>₹{it.price}/day • Dep ₹{it.deposit}</td>
                  <td>{it.stock} units</td>
                  <td style={{ textTransform: 'capitalize', fontWeight: '700', color: it.status === 'active' ? '#16a34a' : '#d97706' }}>{it.status.replace('_', ' ')}</td>
                  <td>
                    <button type="button" onClick={() => toggleListingStatus(it.id)} style={{ padding: '0.3rem 0.65rem', borderRadius: '0.35rem', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.75rem', cursor: 'pointer' }}>
                      {it.status === 'active' ? 'Pause' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.25rem' }}>Manual Availability & Date Blocker</h2>
          <p style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '1rem' }}>
            Block dates for offline bookings or maintenance (online bookings automatically add a +1 buffer day).
          </p>

          <form onSubmit={handleBlockDate} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1.25rem', fontSize: '0.8rem' }}>
            <select value={blockForm.listingTitle} onChange={(e) => setBlockForm({ ...blockForm, listingTitle: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
              {myItems.map((i) => <option key={i.id}>{i.title}</option>)}
            </select>
            <input required type="date" value={blockForm.date} onChange={(e) => setBlockForm({ ...blockForm, date: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
            <input placeholder="Reason (e.g., Offline function)" value={blockForm.reason} onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', flex: 1 }} />
            <button type="submit" className="btn-dark" style={{ padding: '0.5rem 1rem' }}>Block Date</button>
          </form>

          <table className="data-table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Blocked Date</th>
                <th>Reason</th>
                <th>Remove</th>
              </tr>
            </thead>
            <tbody>
              {blockedDates.map((blk) => (
                <tr key={blk.id}>
                  <td><strong>{blk.listingTitle}</strong></td>
                  <td>{blk.date}</td>
                  <td>{blk.reason || 'Manual block'}</td>
                  <td>
                    <button type="button" onClick={() => setBlockedDates(blockedDates.filter((x) => x.id !== blk.id))} style={{ color: '#dc2626', background: 'none', border: 'none', fontWeight: '700', cursor: 'pointer' }}>
                      Unblock
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'quotes' && (
        <div className="panel-box">
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', marginBottom: '0.75rem' }}>Nearby Event Quote Requests (Jaipur)</h2>
          {openLeads.map((lead) => (
            <div key={lead.id} style={{ padding: '0.9rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#d97706' }}>{lead.area} • {lead.date} • {lead.guests} Guests</span>
                <h3 style={{ fontSize: '0.95rem', fontWeight: '700' }}>{lead.eventType}</h3>
                <p style={{ fontSize: '0.78rem', color: '#64748b' }}>Customer Budget: {lead.budget}</p>
              </div>
              {lead.sent ? (
                <span style={{ color: '#16a34a', fontWeight: '700', fontSize: '0.8rem' }}>✓ Quote Sent (₹{lead.quotedAmount})</span>
              ) : (
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="number"
                    placeholder="Your Quote ₹"
                    value={lead.quotedAmount}
                    onChange={(e) => setOpenLeads(openLeads.map((l) => (l.id === lead.id ? { ...l, quotedAmount: e.target.value } : l)))}
                    style={{ width: '115px', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                  <button type="button" onClick={() => sendLeadQuote(lead.id)} className="btn-primary" style={{ fontSize: '0.78rem' }}>
                    <Send size={14} /> Send Quote
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'earnings' && (
        <div>
          <div className="stats-grid">
            <div className="panel-box" style={{ marginBottom: 0 }}>
              <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '700' }}>GROSS RENTAL VOLUME</p>
              <p style={{ fontSize: '1.65rem', fontWeight: '800' }}>₹28,500</p>
            </div>
            <div className="panel-box" style={{ marginBottom: 0 }}>
              <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '700' }}>PLATFORM COMMISSION (12%)</p>
              <p style={{ fontSize: '1.65rem', fontWeight: '800', color: '#dc2626' }}>-₹3,420</p>
            </div>
            <div className="panel-box" style={{ marginBottom: 0 }}>
              <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '700' }}>NET SETTLED PAYOUTS</p>
              <p style={{ fontSize: '1.65rem', fontWeight: '800', color: '#16a34a' }}>₹25,080</p>
            </div>
          </div>
          <div className="panel-box">
            <h3 style={{ fontSize: '1rem', fontWeight: '800', marginBottom: '0.75rem' }}>Razorpay Route Payout Ledger</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Gross Rent</th>
                  <th>Commission</th>
                  <th>Net Payout</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>UR-2026-000118</strong></td>
                  <td>₹12,000</td>
                  <td>₹1,440</td>
                  <td><strong>₹10,560</strong></td>
                  <td style={{ color: '#16a34a', fontWeight: '700' }}>Released to UPI</td>
                </tr>
                <tr>
                  <td><strong>UR-2026-000123</strong></td>
                  <td>₹4,000</td>
                  <td>₹480</td>
                  <td><strong>₹3,520</strong></td>
                  <td style={{ color: '#d97706', fontWeight: '700' }}>In Escrow (48h post-return)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {handoverModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 100 }}>
          <div className="panel-box" style={{ maxWidth: '440px', width: '100%', margin: 0 }}>
            <form onSubmit={submitHandover} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.85rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>
                {handoverModal.stage === 'deliver' ? 'Upload Delivery Check-in Photos' : 'Upload Return Check-out Photos'}
              </h3>
              <p style={{ fontSize: '0.78rem', color: '#64748b' }}>
                Policy requires at least 3 clear photos of the items at handover.
              </p>
              <input type="file" multiple accept="image/*" required onChange={(e) => setPhotoCount(e.target.files.length || 3)} />

              {handoverModal.stage === 'return' && (
                <>
                  <label style={{ fontWeight: '700' }}>Item Return Condition</label>
                  <select value={returnCondition} onChange={(e) => setReturnCondition(e.target.value)} style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
                    <option value="good">Good Condition (Release Customer Deposit)</option>
                    <option value="damaged">Damaged / Missing Items (Open Claim)</option>
                  </select>
                  {returnCondition === 'damaged' && (
                    <input
                      required
                      type="number"
                      placeholder="Claimed Damage Amount (₹)"
                      value={damageClaim}
                      onChange={(e) => setDamageClaim(e.target.value)}
                      style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                    />
                  )}
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setHandoverModal(null)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                <button type="submit" className="btn-primary">Confirm Handover ({photoCount} Photos)</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}