import { useCallback, useContext, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  BarChart3,
  Store,
  Package,
  Scale,
  ClipboardList,
  Wallet,
  Settings,
  Tag,
  Users,
  History,
  Check,
  X,
  FileText,
  FolderTree,
  CreditCard,
  UserPlus,
  Phone,
  Mail,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { api, apiList } from '../services/api';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { useUi } from '../hooks/useUi';
import { AdminChangedContext } from '../context/contexts';
import { valueOrRemove } from '../utils/changes';
import DashboardLayout from '../components/DashboardLayout';
import VendorCredentials from '../components/VendorCredentials';
import DisputePanel from '../components/DisputePanel';
import {
  dateRange,
  daysFromToday,
  imageOf,
  itemsTitle,
  rupees,
  shortDate,
  statusLabel,
  toPaise,
} from '../utils/format';
import { Empty, ErrorBanner, Loading, StatusPill } from '../components/Feedback';

const GROUPS = [
  {
    title: 'Overview',
    items: [
      { id: 'reports', label: 'Reports', icon: BarChart3, description: 'Bookings, revenue and platform health.' },
    ],
  },
  {
    title: 'Bookings and money',
    items: [
      {
        id: 'bookings',
        label: 'Bookings',
        icon: ClipboardList,
        description: 'Every booking, plus checks for new vendors.',
      },
      {
        id: 'disputes',
        label: 'Disputes',
        icon: Scale,
        description: 'Compare the photos and decide how to split the deposit.',
      },
      { id: 'payouts', label: 'Payouts', icon: Wallet, description: 'Release money that is owed to vendors.' },
      { id: 'payments', label: 'Payments', icon: CreditCard, description: 'Payments, refunds and Razorpay events.' },
    ],
  },
  {
    title: 'Marketplace',
    items: [
      {
        id: 'applications',
        label: 'Vendor applications',
        icon: UserPlus,
        description: 'Contact businesses that want to join and create their accounts.',
      },
      {
        id: 'vendors',
        label: 'Vendor KYC',
        shortLabel: 'Vendors',
        icon: Store,
        description: 'Check documents and approve vendors.',
      },
      { id: 'listings', label: 'Listings', icon: Package, description: 'Review listings and choose which to feature.' },
      { id: 'categories', label: 'Categories', icon: FolderTree, description: 'Organise what customers can browse.' },
      {
        id: 'coupons',
        label: 'Coupons',
        icon: Tag,
        description: 'Create discounts and track how often they are used.',
      },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'users', label: 'Users', icon: Users, description: 'Find accounts and block or unblock them.' },
      { id: 'settings', label: 'Settings', icon: Settings, description: 'Change platform fees, limits and rules.' },
      { id: 'audit', label: 'Audit log', icon: History, description: 'See which admin changed what, and when.' },
    ],
  },
];
const QUICK_IDS = ['reports', 'vendors', 'bookings', 'disputes'];

const RATE_KEYS = [
  'commissionRental',
  'commissionService',
  'repeatCommission',
  'repeatCustomerCreditRate',
  'convenienceRate',
  'protectionRate',
  'fulfilmentMargin',
  'gstRate',
  'gatewayFeeRate',
  'serviceAdvanceRate',
];
const MONEY_KEYS = [
  'convenienceMin',
  'convenienceMax',
  'protectionMin',
  'protectionCover',
  'depositMin',
  'vendorCancelCredit',
];
const COUNT_KEYS = [
  'disputeWindowHours',
  'deliveryReportHours',
  'strikesToSuspend',
  'strikeWindowDays',
  'reviewFlagRating',
  'reviewPauseRating',
  'reviewMinCount',
  'opsCheckFirstBookings',
];

function useAction() {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast, ask } = useUi();
  const onAdminChanged = useContext(AdminChangedContext);
  const run = async (fn, success) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      toast(success);
      onAdminChanged();
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, run, toast, ask };
}

function Feedback({ action, resource }) {
  return (
    <>
      <ErrorBanner
        error={resource?.error || action.error}
        reveal={Boolean(action.error)}
        onRetry={resource?.error ? resource.reload : undefined}
      />
    </>
  );
}

const humanize = (key) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

const CHART_DETAILS = {
  formatter: (value, label) => [rupees(value * 100), label],
  itemStyle: { color: 'var(--color-ink)' },
  contentStyle: {
    backgroundColor: 'var(--color-surface)',
    borderColor: 'var(--color-line)',
    borderRadius: '0.75rem',
  },
};

function Reports() {
  const [from, setFrom] = useState(() => daysFromToday(-30));
  const to = daysFromToday(0);
  const loadSummary = useCallback(() => api.get('/admin/reports/summary', { from, to }), [from, to]);
  const loadSeries = useCallback(() => api.get('/admin/reports/timeseries', { from, to, interval: 'day' }), [from, to]);
  const loadTop = useCallback(() => api.get('/admin/reports/top-categories', { from, to, limit: 6 }), [from, to]);
  const summary = useResource(loadSummary);
  const series = useResource(loadSeries, []);
  const top = useResource(loadTop, []);

  if (summary.loading) return <Loading label="Loading reports..." />;
  if (summary.error) return <ErrorBanner error={summary.error} onRetry={summary.reload} />;
  const s = summary.data;
  const chartSeries = series.data.map((r) => ({
    period: r.period.slice(5),
    GMV: r.gmv / 100,
    Revenue: r.revenue / 100,
    Bookings: r.bookings,
  }));
  const chartTop = top.data.map((r) => ({
    name: r.name,
    Rent: r.rent / 100,
    Bookings: r.bookings,
  }));

  return (
    <div className="stack">
      <label className="inline-form">
        From
        <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <span className="muted">to today</span>
      </label>
      <div className="stat-grid">
        <div className="stat-card">
          <span>GMV</span>
          <strong>{rupees(s.gmv)}</strong>
          <small>{s.activeBookings} paid bookings</small>
        </div>
        <div className="stat-card">
          <span>Platform revenue</span>
          <strong>{rupees(s.revenue)}</strong>
          <small>
            Commission {rupees(s.commission)} • Fees {rupees(s.fees)}
          </small>
        </div>
        <div className="stat-card">
          <span>Open disputes</span>
          <strong>{s.openDisputes}</strong>
          <small>Resolve within 72 hours</small>
        </div>
        <div className="stat-card">
          <span>Vendors</span>
          <strong>{s.vendorsByStatus.approved ?? 0} live</strong>
          <small>{s.vendorsByStatus.pending ?? 0} waiting for KYC</small>
        </div>
      </div>

      <div className="panel-box mb-0">
        <h3 className="panel-title">GMV and revenue per day (₹)</h3>
        {chartSeries.length === 0 ? (
          <p className="muted">No paid bookings in this period.</p>
        ) : (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" />
                <XAxis dataKey="period" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip {...CHART_DETAILS} />
                <Legend formatter={(label) => <span className="text-ink-soft">{label}</span>} />
                <Line type="monotone" dataKey="GMV" stroke="var(--color-marigold-600)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Revenue" stroke="var(--color-success-700)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="panel-box mb-0">
        <h3 className="panel-title">Top categories by rent (₹)</h3>
        {chartTop.length === 0 ? (
          <p className="muted">No category data yet.</p>
        ) : (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartTop}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip {...CHART_DETAILS} />
                <Bar dataKey="Rent" fill="var(--color-marigold-600)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="panel-box mb-0">
        <h3 className="panel-title">Bookings by status</h3>
        <div className="chip-row">
          {Object.entries(s.bookingsByStatus).map(([status, n]) => (
            <span key={status} className="chip">
              {statusLabel(status)}: <strong>{n}</strong>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function KycViewer({ vendor, onChanged }) {
  const load = useCallback(() => api.get(`/admin/vendors/${vendor.id}/kyc`), [vendor.id]);
  const kyc = useResource(load);
  const action = useAction();

  const verify = async (kind, verified) => {
    const note = verified
      ? ''
      : await action.ask({
          title: `Mark ${statusLabel(kind)} as not valid?`,
          label: 'What is wrong with this document?',
          confirmLabel: 'Mark as not valid',
          danger: true,
        });
    if (note === null) return;
    if (
      await action.run(
        () =>
          api.patch(`/admin/vendors/${vendor.id}/kyc/${kind}`, {
            verified,
            note: note || undefined,
          }),
        verified ? `${kind} verified.` : `${kind} marked as not valid.`,
      )
    )
      kyc.reload();
  };

  const setStatus = async (status) => {
    const reason =
      status === 'approved'
        ? ''
        : await action.ask({
            title: `${status === 'rejected' ? 'Reject' : 'Suspend'} ${vendor.businessName}?`,
            label: 'Reason',
            confirmLabel: status === 'rejected' ? 'Reject vendor' : 'Suspend vendor',
            danger: true,
          });
    if (reason === null) return;
    if (
      await action.run(() => api.patch(`/admin/vendors/${vendor.id}/status`, { status, reason: reason || undefined }))
    )
      onChanged(`${vendor.businessName}: vendor ${status}.`);
  };

  return (
    <div className="kyc-viewer">
      <Feedback action={action} resource={kyc} />
      {kyc.loading ? (
        <Loading />
      ) : (
        kyc.data && (
          <>
            <small className="muted">
              Document links expire in {Math.round(kyc.data.expiresInSeconds / 60)} minutes.
            </small>
            {kyc.data.docs.length === 0 && <p className="warn">No documents uploaded.</p>}
            {kyc.data.docs.map((d) => (
              <div key={d.kind} className="list-row">
                <span style={{ flex: 1 }}>
                  <FileText size={14} /> <strong>{statusLabel(d.kind)}</strong>{' '}
                  {d.verified ? <span className="good">verified</span> : <span className="warn">not verified</span>}
                  {d.note && <small className="muted"> — {d.note}</small>}
                </span>
                <a href={d.url} target="_blank" rel="noreferrer" className="btn-outline small">
                  View
                </a>
                <button type="button" className="btn-outline small" onClick={() => verify(d.kind, true)}>
                  <Check size={12} /> Valid
                </button>
                <button type="button" className="btn-danger-soft small" onClick={() => verify(d.kind, false)}>
                  <X size={12} /> Invalid
                </button>
              </div>
            ))}
            {kyc.data.missingForApproval.length > 0 && (
              <p className="warn small">Before approval: {kyc.data.missingForApproval.join(', ')}</p>
            )}
          </>
        )
      )}
      <div className="action-row">
        {vendor.status !== 'approved' && (
          <button
            type="button"
            className="btn-primary"
            disabled={kyc.data?.missingForApproval?.length > 0}
            onClick={() => setStatus('approved')}
          >
            Approve vendor
          </button>
        )}
        {vendor.status === 'pending' && (
          <button type="button" className="btn-danger-soft" onClick={() => setStatus('rejected')}>
            Reject
          </button>
        )}
        {vendor.status === 'approved' && (
          <button type="button" className="btn-danger-soft" onClick={() => setStatus('suspended')}>
            Suspend
          </button>
        )}
      </div>
    </div>
  );
}

function Applications() {
  const [status, setStatus] = useState('new');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const load = useCallback(() => apiList('/admin/vendor-applications', { query: { status, limit: 50 } }), [status]);
  const applications = useResource(load, { items: [], meta: {} });
  const action = useAction();

  const act = async (request, success) => {
    setBusy(true);
    await action.run(request, success);
    setBusy(false);
    applications.reload();
  };

  const review = async (application, nextStatus) => {
    const rejecting = nextStatus === 'rejected';
    const note = await action.ask({
      title: rejecting ? `Reject ${application.businessName}?` : `Mark ${application.businessName} as contacted?`,
      label: rejecting ? 'Reason (only admins see this)' : 'Notes from your conversation (only admins see this)',
      confirmLabel: rejecting ? 'Reject application' : 'Mark as contacted',
      danger: rejecting,
    });
    if (note === null) return;
    await act(
      () => api.patch(`/admin/vendor-applications/${application.id}`, { status: nextStatus, note: note || undefined }),
      rejecting ? 'Application rejected.' : 'Marked as contacted.',
    );
  };

  const giveAccess = async (application, replacing) => {
    const sure = await action.ask({
      title: replacing
        ? `Replace the password for ${application.businessName}?`
        : `Create an account for ${application.businessName}?`,
      message: replacing
        ? 'The old temporary password will stop working. You will see the new one only once.'
        : 'Speak to the applicant first. You will see a temporary password only once, and you must send it to them personally.',
      confirmLabel: replacing ? 'Replace password' : 'Create account',
    });
    if (!sure) return;
    await act(
      async () => {
        const path = replacing ? 'password' : 'account';
        const result = await api.post(`/admin/vendor-applications/${application.id}/${path}`);
        setCreated({ businessName: application.businessName, credentials: result.credentials });
      },
      replacing ? 'Temporary password replaced.' : 'Vendor account created.',
    );
  };

  return (
    <div className="stack">
      <select
        className="full-select"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        aria-label="Application status"
      >
        {['new', 'contacted', 'account_created', 'rejected'].map((s) => (
          <option key={s} value={s}>
            {statusLabel(s)}
          </option>
        ))}
      </select>
      <Feedback action={action} resource={applications} />
      {applications.loading ? (
        <Loading />
      ) : applications.data.items.length === 0 ? (
        <Empty title="Nothing here">No applications with this status.</Empty>
      ) : (
        applications.data.items.map((a) => (
          <div key={a.id} className="panel-box mb-0 application-card">
            <div className="booking-head">
              <div>
                <h3>{a.businessName}</h3>
                <p className="muted">
                  {a.name} • Applied {shortDate(a.createdAt)}
                </p>
              </div>
              <StatusPill status={a.status} />
            </div>
            <p className="small">
              {a.vendorType.map(statusLabel).join(', ')} • {a.address}
            </p>
            {a.description && <p>{a.description}</p>}
            {a.adminNote && (
              <p className="small">
                <strong>Admin note:</strong> {a.adminNote}
              </p>
            )}
            <div className="action-row">
              <a href={`tel:${a.phone}`} className="btn-outline">
                <Phone size={14} /> {a.phone}
              </a>
              <a href={`mailto:${a.email}`} className="btn-outline">
                <Mail size={14} /> {a.email}
              </a>
            </div>
            {['new', 'contacted'].includes(a.status) && (
              <div className="action-row">
                <button type="button" className="btn-primary" disabled={busy} onClick={() => giveAccess(a, false)}>
                  <UserPlus size={14} /> Create account
                </button>
                {a.status === 'new' && (
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => review(a, 'contacted')}>
                    Mark as contacted
                  </button>
                )}
                <button type="button" className="btn-danger-soft" disabled={busy} onClick={() => review(a, 'rejected')}>
                  Reject
                </button>
              </div>
            )}
            {a.canReplacePassword && (
              <div className="action-row">
                <button type="button" className="btn-outline" disabled={busy} onClick={() => giveAccess(a, true)}>
                  Replace temporary password
                </button>
              </div>
            )}
          </div>
        ))
      )}
      {applications.data.meta.total > applications.data.items.length && (
        <p className="muted">
          Showing the newest {applications.data.items.length} of {applications.data.meta.total}.
        </p>
      )}
      {created && <VendorCredentials {...created} onClose={() => setCreated(null)} />}
    </div>
  );
}

function Vendors() {
  const [status, setStatus] = useState('pending');
  const [open, setOpen] = useState(null);
  const load = useCallback(() => apiList('/admin/vendors', { query: { status, limit: 50 } }), [status]);
  const vendors = useResource(load, { items: [], meta: {} });
  const { toast } = useUi();

  return (
    <div className="stack">
      <select
        className="full-select"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        aria-label="Vendor status"
      >
        {['pending', 'approved', 'rejected', 'suspended'].map((s) => (
          <option key={s} value={s}>
            {statusLabel(s)}
          </option>
        ))}
      </select>
      <ErrorBanner error={vendors.error} onRetry={vendors.reload} />
      {vendors.loading ? (
        <Loading />
      ) : vendors.data.items.length === 0 ? (
        <Empty title="Nothing here">No vendors with this status.</Empty>
      ) : (
        vendors.data.items.map((v) => (
          <div key={v.id} className="panel-box mb-0">
            <div className="booking-head">
              <div>
                <h3>{v.businessName}</h3>
                <p className="muted">
                  {v.userId?.name} • {v.userId?.email} • {v.userId?.phone || 'no phone'}
                </p>
                <p className="small">
                  {v.vendorType.map(statusLabel).join(', ')} • {v.address} • PAN {v.panMasked || '—'} • GSTIN{' '}
                  {v.gstin || '—'}
                </p>
              </div>
              <StatusPill status={v.status} />
            </div>
            <button type="button" className="btn-outline" onClick={() => setOpen(open === v.id ? null : v.id)}>
              {open === v.id ? 'Hide KYC' : 'Review KYC'}
            </button>
            {open === v.id && (
              <KycViewer
                vendor={v}
                onChanged={(text) => {
                  toast(text);
                  setOpen(null);
                  vendors.reload();
                }}
              />
            )}
          </div>
        ))
      )}
    </div>
  );
}

const PAUSED_BY = {
  vendor: 'Paused by the vendor.',
  admin: 'Paused by an admin.',
  system: 'Paused automatically.',
};

function Listings() {
  const [status, setStatus] = useState('pending_review');
  const action = useAction();
  const load = useCallback(() => apiList('/admin/listings', { query: { status, limit: 50 } }), [status]);
  const listings = useResource(load, { items: [], meta: {} });

  const update = async (l, next) => {
    const question = {
      rejected: {
        title: `Reject ${l.title}?`,
        label: 'Why is this listing rejected?',
        confirmLabel: 'Reject listing',
        danger: true,
      },
      paused: {
        title: `Pause ${l.title}?`,
        message: 'Customers will not see it. The vendor cannot make it live again, but an admin can.',
        label: 'Reason shown to the vendor',
        confirmLabel: 'Pause listing',
        danger: true,
      },
    }[next];
    const reason = question ? await action.ask(question) : '';
    if (reason === null) return;
    if (
      await action.run(
        () => api.patch(`/admin/listings/${l.id}/status`, { status: next, reason: reason || undefined }),
        `Listing ${statusLabel(next).toLowerCase()}.`,
      )
    )
      listings.reload();
  };

  const makeLive = async (l) => {
    const sure = await action.ask({
      title: `Make ${l.title} live again?`,
      message: `${PAUSED_BY[l.pausedBy] ?? 'This listing is paused.'} Customers will be able to see and book it.`,
      confirmLabel: 'Make live',
    });
    if (sure) update(l, 'active');
  };

  const feature = async (l) => {
    const body = l.isFeatured ? { isFeatured: false } : { isFeatured: true, featuredUntil: daysFromToday(14) };
    if (
      await action.run(
        () => api.patch(`/admin/listings/${l.id}/featured`, body),
        l.isFeatured ? 'Removed from featured.' : 'Featured for 14 days.',
      )
    )
      listings.reload();
  };

  return (
    <div className="stack">
      <select
        className="full-select"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        aria-label="Listing status"
      >
        {['pending_review', 'active', 'paused', 'rejected'].map((s) => (
          <option key={s} value={s}>
            {statusLabel(s)}
          </option>
        ))}
      </select>
      <Feedback action={action} resource={listings} />
      {listings.loading ? (
        <Loading />
      ) : listings.data.items.length === 0 ? (
        <Empty title="Nothing here">No listings with this status.</Empty>
      ) : (
        listings.data.items.map((l) => (
          <div key={l.id} className="list-row">
            <img src={imageOf(l)} alt={l.title} className="row-thumb" />
            <span style={{ flex: 1 }}>
              <strong>{l.title}</strong>
              <br />
              <small className="muted">
                {l.vendorId?.businessName ?? ''}{' '}
                {l.type === 'rental' ? `• ${rupees(l.pricePerDay)}/day` : `• from ${rupees(l.priceFrom)}`} •{' '}
                {l.images?.length ?? 0} photos
              </small>
              {l.status === 'paused' && l.pausedBy && (
                <>
                  <br />
                  <small className="warn">
                    {PAUSED_BY[l.pausedBy]} {l.statusReason}
                  </small>
                </>
              )}
            </span>
            {l.status === 'pending_review' && (
              <>
                <button type="button" className="btn-primary small" onClick={() => update(l, 'active')}>
                  Approve
                </button>
                <button type="button" className="btn-danger-soft small" onClick={() => update(l, 'rejected')}>
                  Reject
                </button>
              </>
            )}
            {l.status === 'paused' && (
              <button type="button" className="btn-primary small" disabled={action.busy} onClick={() => makeLive(l)}>
                Make live
              </button>
            )}
            {l.status === 'active' && (
              <>
                <button type="button" className="btn-outline small" onClick={() => feature(l)}>
                  {l.isFeatured ? 'Unfeature' : 'Feature'}
                </button>
                <button type="button" className="btn-danger-soft small" onClick={() => update(l, 'paused')}>
                  Pause
                </button>
              </>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function DisputeCard({ dispute, onDone, onOpen, action }) {
  const deposit = dispute.bookingId?.amounts?.deposit ?? 0;
  const [vendorShare, setVendorShare] = useState(
    String(dispute.claimAmount ? Math.min(dispute.claimAmount, deposit) / 100 : 0),
  );
  const vendorPaise = Math.max(0, Math.min(deposit, toPaise(vendorShare || 0)));
  const customerPaise = deposit - vendorPaise;
  const b = dispute.bookingId;
  const evidence = dispute.evidence ?? [];
  const responses = dispute.responses ?? [];
  const firstMessage = responses[0]?.message;

  const resolve = async (body, question, success) => {
    const note = await action.ask({
      ...question,
      label: 'Note for the customer and vendor',
      danger: true,
    });
    if (note === null) return;
    const request = () => api.patch(`/admin/disputes/${dispute.id}/resolve`, { ...body, ...(note ? { note } : {}) });
    if (await action.run(request, success)) onDone();
  };

  const split = () =>
    resolve(
      { vendorShare: vendorPaise, customerShare: customerPaise },
      {
        title: `Split the deposit for ${b?.bookingNo}?`,
        message: `The vendor gets ${rupees(vendorPaise)} and the customer gets ${rupees(customerPaise)} back. You cannot undo this.`,
        confirmLabel: 'Split deposit',
      },
      'Dispute resolved and deposit split.',
    );

  const refundAll = () =>
    resolve(
      { refundAll: true },
      {
        title: `Refund the customer in full for ${b?.bookingNo}?`,
        message:
          'This cancels the booking and refunds everything the customer paid, including the deposit. You cannot undo this.',
        confirmLabel: 'Refund in full',
      },
      'Customer fully refunded.',
    );

  return (
    <div className="panel-box mb-0">
      <div className="booking-head">
        <div>
          <span className="booking-no">{b?.bookingNo}</span>
          <h3>{statusLabel(dispute.reason)}</h3>
          <p className="muted">
            {b?.customerId?.name} vs {b?.vendorId?.businessName} • {b && dateRange(b.startDate, b.endDate)}
          </p>
          {firstMessage && <p>“{firstMessage}”</p>}
          <p className="small">
            Deposit held {rupees(deposit)} • Claimed {rupees(dispute.claimAmount)} • Booking total{' '}
            {rupees(b?.amounts?.total)}
          </p>
        </div>
        <StatusPill status={dispute.status} />
      </div>
      {['deliveryPhotos', 'returnPhotos'].map((key) =>
        b?.handover?.[key]?.length ? (
          <div key={key} className="photo-strip">
            <p>{key === 'deliveryPhotos' ? 'Delivery photos' : 'Return photos'}</p>
            <div>
              {b.handover[key].map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  <img src={url} alt={key} />
                </a>
              ))}
            </div>
          </div>
        ) : null,
      )}
      {evidence.length > 0 && (
        <div className="photo-strip">
          <p>Dispute evidence</p>
          <div>
            {evidence.map((url) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                <img src={url} alt="Dispute evidence" />
              </a>
            ))}
          </div>
        </div>
      )}
      <div className="action-row">
        <button type="button" className="btn-outline" onClick={() => onOpen(dispute)}>
          <FileText size={14} /> View evidence and messages ({responses.length})
        </button>
      </div>
      {dispute.status === 'open' && (
        <div className="inline-form">
          <label>
            Vendor gets (₹ from deposit)
            <input
              type="number"
              min={0}
              max={deposit / 100}
              value={vendorShare}
              onChange={(e) => setVendorShare(e.target.value)}
            />
          </label>
          <span className="muted">Customer gets {rupees(customerPaise)}</span>
          <button type="button" className="btn-primary" disabled={action.busy} onClick={split}>
            Split deposit
          </button>
          <button type="button" className="btn-danger-soft" disabled={action.busy} onClick={refundAll}>
            Refund customer in full
          </button>
        </div>
      )}
    </div>
  );
}

function Disputes() {
  const [status, setStatus] = useState('open');
  const [opened, setOpened] = useState(null);
  const action = useAction();
  const load = useCallback(() => apiList('/admin/disputes', { query: { status, limit: 50 } }), [status]);
  const disputes = useResource(load, { items: [], meta: {} });
  return (
    <div className="stack">
      <select
        className="full-select"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        aria-label="Dispute status"
      >
        <option value="open">Open</option>
        <option value="resolved">Resolved</option>
      </select>
      <Feedback action={action} resource={disputes} />
      {disputes.loading ? (
        <Loading />
      ) : disputes.data.items.length === 0 ? (
        <Empty title="No disputes">Nothing to resolve right now.</Empty>
      ) : (
        disputes.data.items.map((d) => (
          <DisputeCard key={d.id} dispute={d} onDone={disputes.reload} onOpen={setOpened} action={action} />
        ))
      )}
      {opened && (
        <DisputePanel
          bookingId={opened.bookingId?.id ?? opened.bookingId?._id}
          title={`Dispute for ${opened.bookingId?.bookingNo}`}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}

function Bookings() {
  const [status, setStatus] = useState('');
  const [opsOnly, setOpsOnly] = useState(false);
  const action = useAction();
  const load = useCallback(
    () =>
      apiList('/admin/bookings', {
        query: {
          limit: 50,
          ...(status ? { status } : {}),
          ...(opsOnly ? { opsCheck: 'pending' } : {}),
        },
      }),
    [status, opsOnly],
  );
  const bookings = useResource(load, { items: [], meta: {} });

  const opsCheck = async (b) => {
    const note = await action.ask({
      title: `Record the ops check for ${b.bookingNo}`,
      message: 'For example, you called the vendor and confirmed the stock.',
      label: 'Note',
      confirmLabel: 'Record check',
    });
    if (note === null) return;
    if (
      await action.run(
        () => api.post(`/admin/bookings/${b.id}/ops-check`, { note: note || undefined }),
        'Ops check recorded.',
      )
    )
      bookings.reload();
  };

  return (
    <div className="stack">
      <div className="inline-form">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Booking status">
          <option value="">All statuses</option>
          {[
            'awaiting_payment',
            'pending_vendor',
            'confirmed',
            'delivered',
            'in_use',
            'returned',
            'disputed',
            'completed',
            'cancelled',
          ].map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
        <label className="consent">
          <input type="checkbox" checked={opsOnly} onChange={(e) => setOpsOnly(e.target.checked)} /> Needs ops check
          (new vendors)
        </label>
      </div>
      <Feedback action={action} resource={bookings} />
      {bookings.loading ? (
        <Loading />
      ) : (
        <div className="table-wrap" role="region" tabIndex={0} aria-label="Bookings table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Booking</th>
                <th>Customer</th>
                <th>Vendor</th>
                <th>Dates</th>
                <th>Total</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {bookings.data.items.map((b) => (
                <tr key={b.id}>
                  <td>
                    <strong>{b.bookingNo}</strong>
                    <br />
                    <small className="muted">{itemsTitle(b)}</small>
                  </td>
                  <td>{b.customerId?.name}</td>
                  <td>{b.vendorId?.businessName}</td>
                  <td>{dateRange(b.startDate, b.endDate)}</td>
                  <td>{rupees(b.amounts?.total)}</td>
                  <td>
                    <StatusPill status={b.status} />
                  </td>
                  <td>
                    {b.opsCheck?.required && !b.opsCheck?.doneAt && (
                      <button type="button" className="btn-outline small" onClick={() => opsCheck(b)}>
                        Ops check
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {bookings.data.items.length === 0 && <p className="muted">No bookings.</p>}
        </div>
      )}
    </div>
  );
}

function Payouts() {
  const [status, setStatus] = useState('pending');
  const action = useAction();
  const load = useCallback(() => apiList('/admin/payouts', { query: { status, limit: 50 } }), [status]);
  const payouts = useResource(load, { items: [], meta: {} });

  const release = async (p) => {
    const sure = await action.ask({
      title: `Release ${rupees(p.amount)} to ${p.vendorId?.businessName}?`,
      message: `This marks the ${statusLabel(p.stage).toLowerCase()} payout for ${p.bookingId?.bookingNo} as paid. Other payouts that are due for this booking will also be released. You cannot undo this.`,
      confirmLabel: 'Release payout',
    });
    if (!sure) return;
    if (
      await action.run(
        () => api.post(`/admin/payouts/${p.bookingId?.id || p.bookingId?._id}/release`),
        'Payout released to the vendor.',
      )
    )
      payouts.reload();
  };

  return (
    <div className="stack">
      <select
        className="full-select"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        aria-label="Payout status"
      >
        <option value="pending">Waiting to be released</option>
        <option value="released">Released</option>
      </select>
      <Feedback action={action} resource={payouts} />
      {payouts.loading ? (
        <Loading />
      ) : payouts.data.items.length === 0 ? (
        <Empty title="No payouts">Nothing in this list.</Empty>
      ) : (
        payouts.data.items.map((p) => (
          <div key={p.id} className="list-row">
            <span style={{ flex: 1 }}>
              <strong>{p.vendorId?.businessName}</strong> • {p.bookingId?.bookingNo} • {statusLabel(p.stage)}
              <br />
              <small className="muted">
                {p.vendorId?.payout?.upiId || 'No UPI on file'} • booking {statusLabel(p.bookingId?.status || '')} •{' '}
                {shortDate(p.createdAt)}
              </small>
            </span>
            <strong>{rupees(p.amount)}</strong>
            {status === 'pending' && (
              <button type="button" className="btn-primary small" disabled={action.busy} onClick={() => release(p)}>
                Release
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

const NEW_COUPON = {
  code: '',
  description: '',
  type: 'percent',
  value: 10,
  maxDiscount: '',
  minOrder: '',
  validTo: '',
  usageLimit: '',
  perUserLimit: 1,
};

function couponToForm(c) {
  const amount = (paise) => (paise ? String(paise / 100) : '');
  return {
    code: c.code,
    description: c.description ?? '',
    type: c.type,
    value: c.type === 'flat' ? c.value / 100 : c.value,
    maxDiscount: amount(c.maxDiscount),
    minOrder: amount(c.minOrder),
    validTo: c.validTo?.slice(0, 10) ?? '',
    usageLimit: c.usageLimit ? String(c.usageLimit) : '',
    perUserLimit: c.perUserLimit ?? 1,
  };
}

function couponNote(c) {
  if (c.validTo && c.validTo.slice(0, 10) < daysFromToday(0)) return 'Expired. Edit the end date to use it again.';
  if (c.usageLimit && c.usedCount >= c.usageLimit) return 'Fully used. Edit the total uses to use it again.';
  return '';
}

function Coupons() {
  const [form, setForm] = useState(NEW_COUPON);
  const [editing, setEditing] = useState(null);
  const formRef = useRef(null);
  const action = useAction();
  const load = useCallback(() => apiList('/admin/coupons', { query: { limit: 50 } }), []);
  const coupons = useResource(load, { items: [], meta: {} });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const close = () => {
    setEditing(null);
    setForm(NEW_COUPON);
  };

  const edit = (c) => {
    setEditing(c);
    setForm(couponToForm(c));
    formRef.current?.scrollIntoView?.({ block: 'center' });
  };

  const save = async (e) => {
    e.preventDefault();
    const body = {
      ...(editing ? {} : { code: form.code }),
      description: valueOrRemove(form.description, editing?.description),
      type: form.type,
      value: form.type === 'flat' ? toPaise(form.value) : Number(form.value),
      maxDiscount: valueOrRemove(toPaise(form.maxDiscount || 0), editing?.maxDiscount),
      minOrder: toPaise(form.minOrder || 0),
      validTo: valueOrRemove(form.validTo, editing?.validTo),
      usageLimit: valueOrRemove(Number(form.usageLimit), editing?.usageLimit),
      perUserLimit: Number(form.perUserLimit) || 1,
    };
    const request = () =>
      editing ? api.patch(`/admin/coupons/${editing.id}`, body) : api.post('/admin/coupons', body);
    const success = editing ? `${editing.code} saved.` : `Coupon ${form.code.toUpperCase()} created.`;
    if (await action.run(request, success)) {
      close();
      coupons.reload();
    }
  };

  const toggle = async (c) => {
    const request = () =>
      c.isActive ? api.delete(`/admin/coupons/${c.id}`) : api.patch(`/admin/coupons/${c.id}`, { isActive: true });
    if (await action.run(request, `${c.code} switched ${c.isActive ? 'off' : 'on'}.`)) coupons.reload();
  };

  return (
    <div className="stack">
      <form ref={formRef} onSubmit={save} className="panel-box form-grid mb-0">
        <h2 className="panel-title mb-0 span-2">{editing ? `Edit ${editing.code}` : 'New coupon'}</h2>
        <label>
          Code
          <input
            required
            disabled={Boolean(editing)}
            pattern="[A-Za-z0-9]{3,20}"
            value={form.code}
            onChange={set('code')}
            placeholder="DIWALI10"
          />
        </label>
        <label>
          Type
          <select value={form.type} onChange={set('type')}>
            <option value="percent">Percent off</option>
            <option value="flat">Flat ₹ off</option>
          </select>
        </label>
        <label>
          {form.type === 'percent' ? 'Percent' : 'Amount (₹)'}
          <input
            type="number"
            min={1}
            max={form.type === 'percent' ? 100 : undefined}
            required
            value={form.value}
            onChange={set('value')}
          />
        </label>
        <label>
          Max discount (₹)
          <input type="number" min={0} value={form.maxDiscount} onChange={set('maxDiscount')} />
        </label>
        <label>
          Minimum order (₹)
          <input type="number" min={0} value={form.minOrder} onChange={set('minOrder')} />
        </label>
        <label>
          Valid until
          <input type="date" value={form.validTo} onChange={set('validTo')} />
        </label>
        <label>
          Total uses
          <input type="number" min={1} value={form.usageLimit} onChange={set('usageLimit')} />
        </label>
        <label>
          Uses per customer
          <input type="number" min={1} required value={form.perUserLimit} onChange={set('perUserLimit')} />
        </label>
        <label>
          Description
          <input value={form.description} onChange={set('description')} />
        </label>
        <div className="action-row span-2">
          <button type="submit" className="btn-primary" disabled={action.busy}>
            {editing ? 'Save changes' : 'Create coupon'}
          </button>
          {editing && (
            <button type="button" className="btn-outline" onClick={close}>
              Cancel
            </button>
          )}
        </div>
      </form>
      <Feedback action={action} resource={coupons} />
      {coupons.data.items.map((c) => (
        <div key={c.id} className="list-row">
          <span style={{ flex: 1 }}>
            <strong>{c.code}</strong> — {c.type === 'percent' ? `${c.value}% off` : `${rupees(c.value)} off`}
            {c.maxDiscount ? ` (max ${rupees(c.maxDiscount)})` : ''}
            <br />
            <small className="muted">
              Used {c.usedCount ?? 0}
              {c.usageLimit ? `/${c.usageLimit}` : ''} {c.validTo ? `• until ${shortDate(c.validTo)}` : ''}{' '}
              {c.minOrder ? `• min ${rupees(c.minOrder)}` : ''}
            </small>
            {couponNote(c) && (
              <>
                <br />
                <small className="warn">{couponNote(c)}</small>
              </>
            )}
          </span>
          <StatusPill status={c.isActive ? 'active' : 'paused'} />
          <button type="button" className="btn-outline small" onClick={() => edit(c)}>
            Edit
          </button>
          <button
            type="button"
            className={c.isActive ? 'btn-danger-soft small' : 'btn-outline small'}
            disabled={action.busy}
            onClick={() => toggle(c)}
          >
            {c.isActive ? 'Switch off' : 'Switch on'}
          </button>
        </div>
      ))}
    </div>
  );
}

function UsersTab() {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const action = useAction();
  const load = useCallback(
    () =>
      apiList('/admin/users', {
        query: {
          limit: 50,
          ...(search ? { q: search } : {}),
          ...(role ? { role } : {}),
        },
      }),
    [search, role],
  );
  const users = useResource(load, { items: [], meta: {} });

  const toggle = async (u) => {
    const reason = u.isBlocked
      ? ''
      : await action.ask({
          title: `Block ${u.name}?`,
          message: 'They will be signed out straight away.',
          label: 'Reason',
          confirmLabel: 'Block user',
          danger: true,
        });
    if (reason === null) return;
    if (
      await action.run(
        () =>
          api.patch(`/admin/users/${u.id}/status`, {
            isBlocked: !u.isBlocked,
            reason: reason || undefined,
          }),
        u.isBlocked ? 'User unblocked.' : 'User blocked and signed out.',
      )
    )
      users.reload();
  };

  return (
    <div className="stack">
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, email or phone"
          aria-label="Search users"
        />
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="vendor">Vendors</option>
          <option value="admin">Admins</option>
        </select>
        <button type="submit" className="btn-dark">
          Search
        </button>
      </form>
      <Feedback action={action} resource={users} />
      {users.loading ? (
        <Loading />
      ) : (
        <div className="table-wrap" role="region" tabIndex={0} aria-label="Users table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Credit</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.data.items.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.phone || '—'}</td>
                  <td>{u.role}</td>
                  <td>{rupees(u.creditBalance)}</td>
                  <td>{shortDate(u.createdAt)}</td>
                  <td>
                    {u.role !== 'admin' && (
                      <button
                        type="button"
                        className={u.isBlocked ? 'btn-outline small' : 'btn-danger-soft small'}
                        onClick={() => toggle(u)}
                      >
                        {u.isBlocked ? 'Unblock' : 'Block'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function toForm(s) {
  return Object.fromEntries([
    ...RATE_KEYS.map((k) => [k, String(Math.round((s[k] ?? 0) * 10000) / 100)]),
    ...MONEY_KEYS.map((k) => [k, String((s[k] ?? 0) / 100)]),
    ...COUNT_KEYS.map((k) => [k, String(s[k] ?? 0)]),
  ]);
}

function SettingsForm({ initial, onSaved }) {
  const [form, setForm] = useState(() => toForm(initial));
  const action = useAction();

  const save = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries([
      ...RATE_KEYS.map((k) => [k, Number(form[k]) / 100]),
      ...MONEY_KEYS.map((k) => [k, toPaise(form[k])]),
      ...COUNT_KEYS.map((k) => [k, Number(form[k])]),
    ]);
    if (await action.run(() => api.patch('/admin/settings', body), 'Settings saved. New bookings use them right away.'))
      onSaved();
  };

  const reset = async () => {
    const sure = await action.ask({
      title: 'Restore the default settings?',
      message: 'All fees and rules go back to their default values.',
      confirmLabel: 'Restore defaults',
      danger: true,
    });
    if (!sure) return;
    if (await action.run(() => api.post('/admin/settings/reset'), 'Settings restored to defaults.')) onSaved();
  };

  const field = (k, suffix) => (
    <label key={k}>
      {humanize(k)} {suffix}
      <input
        type="number"
        step="any"
        min={0}
        value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
      />
    </label>
  );

  return (
    <form onSubmit={save} className="panel-box mb-0">
      <Feedback action={action} />
      <h3 className="panel-title">Rates (%)</h3>
      <div className="form-grid-3">{RATE_KEYS.map((k) => field(k, '(%)'))}</div>
      <h3 className="panel-title" style={{ marginTop: '1rem' }}>
        Amounts (₹)
      </h3>
      <div className="form-grid-3">{MONEY_KEYS.map((k) => field(k, '(₹)'))}</div>
      <h3 className="panel-title" style={{ marginTop: '1rem' }}>
        Rules
      </h3>
      <div className="form-grid-3">{COUNT_KEYS.map((k) => field(k, ''))}</div>
      <div className="action-row">
        <button type="submit" className="btn-primary">
          Save settings
        </button>
        <button type="button" className="btn-outline" onClick={reset}>
          Restore defaults
        </button>
      </div>
    </form>
  );
}

function SettingsTab() {
  const load = useCallback(() => api.get('/admin/settings'), []);
  const settings = useResource(load);
  if (settings.loading) return <Loading />;
  if (settings.error) return <ErrorBanner error={settings.error} onRetry={settings.reload} />;
  return <SettingsForm key={JSON.stringify(settings.data)} initial={settings.data} onSaved={settings.reload} />;
}

function Audit() {
  const load = useCallback(() => apiList('/admin/audit-logs', { query: { limit: 50 } }), []);
  const logs = useResource(load, { items: [], meta: {} });
  if (logs.loading) return <Loading />;
  return (
    <div className="table-wrap" role="region" tabIndex={0} aria-label="Audit log table">
      <ErrorBanner error={logs.error} onRetry={logs.reload} />
      <table className="data-table">
        <thead>
          <tr>
            <th>When</th>
            <th>Action</th>
            <th>Target</th>
            <th>By</th>
          </tr>
        </thead>
        <tbody>
          {logs.data.items.map((l) => (
            <tr key={l.id}>
              <td>{new Date(l.createdAt).toLocaleString('en-IN')}</td>
              <td>{l.action}</td>
              <td>
                {l.targetType} {String(l.targetId ?? '').slice(-6)}
              </td>
              <td>{l.actorId?.name || String(l.actorId ?? '').slice(-6)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NEW_CATEGORY = { name: '', slug: '', icon: '', sortOrder: 0, parentId: '' };

const slugify = (text) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function Categories() {
  const [form, setForm] = useState(NEW_CATEGORY);
  const [editing, setEditing] = useState(null);
  const action = useAction();
  const load = useCallback(() => api.get('/admin/categories'), []);
  const categories = useResource(load, []);
  const top = categories.data.filter((c) => !c.parentId);

  const create = async (e) => {
    e.preventDefault();
    const body = {
      name: form.name,
      slug: form.slug || slugify(form.name),
      icon: form.icon || undefined,
      sortOrder: Number(form.sortOrder) || 0,
      parentId: form.parentId || null,
    };
    if (await action.run(() => api.post('/admin/categories', body), `Category ${form.name} created.`)) {
      setForm(NEW_CATEGORY);
      categories.reload();
    }
  };

  const update = async (c, body, success) => {
    if (await action.run(() => api.patch(`/admin/categories/${c.id}`, body), success)) {
      setEditing(null);
      categories.reload();
    }
  };

  return (
    <div className="stack">
      <form onSubmit={create} className="panel-box form-grid-3 mb-0">
        <label>
          Name
          <input
            required
            minLength={2}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          Slug
          <input
            value={form.slug}
            placeholder={slugify(form.name) || 'auto'}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
        </label>
        <label>
          Parent
          <select value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
            <option value="">None (top level)</option>
            {top.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Icon (emoji)
          <input maxLength={10} value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
        </label>
        <label>
          Sort order
          <input
            type="number"
            value={form.sortOrder}
            onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
          />
        </label>
        <button type="submit" className="btn-primary" style={{ alignSelf: 'end' }}>
          Add category
        </button>
      </form>
      <Feedback action={action} resource={categories} />
      {categories.loading ? (
        <Loading />
      ) : (
        categories.data.map((c) => (
          <div key={c.id} className="list-row">
            <span style={{ flex: 1 }}>
              {editing?.id === c.id ? (
                <input
                  aria-label="Category name"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              ) : (
                <>
                  {c.icon} <strong>{c.name}</strong>{' '}
                  <small className="muted">
                    /{c.slug}
                    {c.parentId
                      ? ` • under ${categories.data.find((p) => p.id === String(c.parentId))?.name ?? ''}`
                      : ''}
                  </small>
                </>
              )}
            </span>
            <StatusPill status={c.isActive ? 'active' : 'paused'} />
            {editing?.id === c.id ? (
              <button
                type="button"
                className="btn-primary small"
                onClick={() => update(c, { name: editing.name }, 'Category renamed.')}
              >
                Save
              </button>
            ) : (
              <button
                type="button"
                className="btn-outline small"
                onClick={() => setEditing({ id: c.id, name: c.name })}
              >
                Rename
              </button>
            )}
            <button
              type="button"
              className={c.isActive ? 'btn-danger-soft small' : 'btn-outline small'}
              onClick={() =>
                update(c, { isActive: !c.isActive }, c.isActive ? 'Category hidden.' : 'Category shown again.')
              }
            >
              {c.isActive ? 'Hide' : 'Show'}
            </button>
          </div>
        ))
      )}
    </div>
  );
}

function Payments() {
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const load = useCallback(
    () =>
      apiList('/admin/payments', {
        query: { limit: 50, ...(kind ? { kind } : {}), ...(status ? { status } : {}) },
      }),
    [kind, status],
  );
  const payments = useResource(load, { items: [], meta: {} });
  const loadHooks = useCallback(() => api.get('/admin/webhooks'), []);
  const hooks = useResource(loadHooks, []);

  return (
    <div className="stack">
      <div className="inline-form">
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Payment kind">
          <option value="">All kinds</option>
          <option value="charge">Customer payments</option>
          <option value="refund">Refunds</option>
          <option value="deposit_refund">Deposit refunds</option>
          <option value="payout">Vendor payouts</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Payment status">
          <option value="">Any status</option>
          <option value="created">Created</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
        </select>
        <span className="muted">{payments.data.meta.total ?? 0} records</span>
      </div>
      <ErrorBanner error={payments.error} onRetry={payments.reload} />
      {payments.loading ? (
        <Loading />
      ) : (
        <div className="table-wrap" role="region" tabIndex={0} aria-label="Payments table">
          <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Kind</th>
                <th>Stage</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Razorpay reference</th>
              </tr>
            </thead>
            <tbody>
              {payments.data.items.map((p) => (
                <tr key={p.id}>
                  <td>{new Date(p.createdAt).toLocaleString('en-IN')}</td>
                  <td>{statusLabel(p.kind)}</td>
                  <td>{statusLabel(p.stage)}</td>
                  <td>{rupees(p.amount)}</td>
                  <td>
                    <StatusPill status={p.status} />
                  </td>
                  <td>
                    <small>{p.razorpayPaymentId || p.razorpayOrderId || p.razorpayId || '—'}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {payments.data.items.length === 0 && <p className="muted">No payments match.</p>}
        </div>
      )}

      <div className="panel-box mb-0">
        <h3 className="panel-title">Razorpay webhooks (latest 50)</h3>
        <ErrorBanner error={hooks.error} onRetry={hooks.reload} />
        {hooks.data.length === 0 && <p className="muted">No webhook events received yet.</p>}
        {hooks.data.map((h) => (
          <div key={h.id} className="list-row">
            <span style={{ flex: 1 }}>
              <strong>{h.event}</strong> <small className="muted">{h.eventId}</small>
            </span>
            <small>{h.result || 'processed'}</small>
            <small className="muted">{new Date(h.createdAt).toLocaleString('en-IN')}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

const VIEWS = {
  reports: Reports,
  applications: Applications,
  vendors: Vendors,
  listings: Listings,
  disputes: Disputes,
  bookings: Bookings,
  payouts: Payouts,
  payments: Payments,
  categories: Categories,
  coupons: Coupons,
  users: UsersTab,
  settings: SettingsTab,
  audit: Audit,
};

async function loadCounts() {
  const waiting = (endpoint, query) => apiList(endpoint, { query: { ...query, limit: 1 } }).then((r) => r.meta.total);
  const [applications, vendors, listings, disputes, payouts] = await Promise.all([
    waiting('/admin/vendor-applications', { status: 'new' }),
    waiting('/admin/vendors', { status: 'pending' }),
    waiting('/admin/listings', { status: 'pending_review' }),
    waiting('/admin/disputes', { status: 'open' }),
    waiting('/admin/payouts', { status: 'pending' }),
  ]);
  return { applications, vendors, listings, disputes, payouts };
}

export default function AdminPage() {
  const location = useLocation();
  const segment = location.pathname.split('/').filter(Boolean)[1];
  const active = VIEWS[segment] ? segment : 'reports';
  const View = VIEWS[active];
  const { data: counts, reload: refreshCounts } = useResource(loadCounts, {});
  useSocketEvent('notification:new', refreshCounts);

  return (
    <AdminChangedContext.Provider value={refreshCounts}>
      <DashboardLayout
        name="Admin"
        title="Admin panel"
        subtitle="Utsav Rent operations"
        basePath="/admin"
        homeId="reports"
        groups={GROUPS}
        quickIds={QUICK_IDS}
        active={active}
        counts={counts}
      >
        <View />
      </DashboardLayout>
    </AdminChangedContext.Provider>
  );
}
