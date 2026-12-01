import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, FileCheck, MapPin, Wallet, Send } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { useUi } from '../hooks/useUi';
import { VENDOR_TYPES } from '../utils/constants';
import { needsApplication } from '../utils/vendorStatus';
import { ErrorBanner, Loading, StatusPill } from '../components/Feedback';
import AddressSearch from '../components/AddressSearch';
import PhotoUploader from '../components/PhotoUploader';

const KYC_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const KYC_FIELDS = [
  { kind: 'aadhaar', label: 'Aadhaar card', required: true },
  { kind: 'pan', label: 'PAN card', required: true },
  { kind: 'shop_photo', label: 'Shop or warehouse photo', required: true },
  {
    kind: 'gst',
    label: 'GST certificate (needed if you give a GSTIN)',
    required: false,
  },
  { kind: 'shop_license', label: 'Shop licence (optional)', required: false },
];

function ExistingApplication({ vendor }) {
  const navigate = useNavigate();
  return (
    <div className="panel-box" style={{ maxWidth: '720px', margin: '0 auto' }}>
      <h1 className="panel-title big">
        <Store size={20} color="var(--color-marigold-600)" /> {vendor.businessName}
      </h1>
      <p>
        Approval status: <StatusPill status={vendor.status} />
      </p>
      {vendor.status === 'pending' && (
        <p className="muted">Our team is checking your KYC documents. This usually takes one working day.</p>
      )}
      {vendor.status === 'suspended' && (
        <p className="warn">
          Your vendor account is suspended{vendor.statusReason ? `: ${vendor.statusReason}` : ''}. Contact support.
        </p>
      )}
      {vendor.status === 'approved' && (
        <button type="button" className="btn-primary" onClick={() => navigate('/vendor')}>
          Open vendor dashboard
        </button>
      )}
    </div>
  );
}

export default function VendorOnboardingPage() {
  const load = useCallback(
    () => api.get('/vendors/me').catch((err) => (err.status === 404 ? null : Promise.reject(err))),
    [],
  );
  const existing = useResource(load);

  if (existing.loading) return <Loading label="Loading your vendor profile..." />;
  if (existing.error) return <ErrorBanner error={existing.error} onRetry={existing.reload} />;
  if (!needsApplication(existing.data)) return <ExistingApplication vendor={existing.data} />;
  return <ApplicationForm vendor={existing.data} onSent={existing.reload} />;
}

function ApplicationForm({ vendor, onSent }) {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({
    businessName: vendor?.businessName ?? '',
    vendorType: vendor?.vendorType ?? [],
    description: vendor?.description ?? '',
    address: vendor?.address ?? '',
    location: null,
    serviceRadiusKm: vendor?.serviceRadiusKm ?? 25,
    pan: '',
    gstin: vendor?.gstin ?? '',
    upiId: vendor?.payout?.upiId ?? '',
    bankLast4: vendor?.payout?.bankLast4 ?? '',
  });
  const [docs, setDocs] = useState({});
  const [error, setError] = useState(null);
  const { toast } = useUi();
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const toggleType = (id) =>
    setForm({
      ...form,
      vendorType: form.vendorType.includes(id) ? form.vendorType.filter((t) => t !== id) : [...form.vendorType, id],
    });

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (form.vendorType.length === 0) return setError({ message: 'Pick at least one business category.' });
    if (!form.location)
      return setError({ message: 'Search and pick your shop location so customers nearby can find you.' });
    const missing = KYC_FIELDS.filter((f) => f.required && !docs[f.kind]?.length);
    if (missing.length) return setError({ message: `Upload: ${missing.map((f) => f.label).join(', ')}` });
    if (form.gstin && !docs.gst?.length)
      return setError({ message: 'Upload your GST certificate because you entered a GSTIN.' });
    if (!form.upiId && !form.bankLast4) return setError({ message: 'Add a UPI id or bank account so we can pay you.' });

    const kycDocs = Object.entries(docs).flatMap(([kind, files]) =>
      files.map((f) => ({ kind, fileKey: f.fileKey || f.publicId || f.url })),
    );
    setSubmitting(true);
    try {
      await api.post('/vendors/apply', {
        businessName: form.businessName,
        vendorType: form.vendorType,
        description: form.description || undefined,
        address: form.address,
        location: form.location,
        serviceRadiusKm: Number(form.serviceRadiusKm),
        pan: form.pan || undefined,
        gstin: form.gstin || undefined,
        kycDocs,
        payout: {
          ...(form.upiId ? { upiId: form.upiId } : {}),
          ...(form.bankLast4 ? { bankLast4: form.bankLast4 } : {}),
        },
      });
      await refreshUser();
      toast('Details sent. We will check your documents soon.');
      onSent();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="stack" style={{ maxWidth: '820px', margin: '0 auto' }}>
      <div className="panel-box mb-0">
        <h1 className="panel-title big">
          <Store size={20} color="var(--color-marigold-600)" /> Complete your vendor profile
        </h1>
        <p className="muted">
          Add your shop location, documents and payout details. Once we have checked your documents, you can start
          listing items.
        </p>
        {vendor?.status === 'rejected' && (
          <p className="warn">
            Your details were not approved{vendor.statusReason ? `: ${vendor.statusReason}` : ''}. Fix the details below
            and send it again.
          </p>
        )}
      </div>

      <ErrorBanner error={error} reveal />

      <div className="panel-box mb-0">
        <h2 className="panel-title">Business details</h2>
        <div className="form-grid">
          <label className="span-2">
            Business name
            <input
              required
              minLength={2}
              value={form.businessName}
              onChange={set('businessName')}
              placeholder="Shree Ram Tent House"
            />
          </label>
          <label className="span-2">
            About your business
            <textarea
              rows={3}
              value={form.description}
              onChange={set('description')}
              placeholder="What you rent, years in business, areas you serve..."
            />
          </label>
        </div>
        <p className="small strong" style={{ marginTop: '0.75rem' }}>
          What do you offer?
        </p>
        <div className="chip-row">
          {VENDOR_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip ${form.vendorType.includes(t.id) ? 'active' : ''}`}
              onClick={() => toggleType(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">
          <MapPin size={17} color="var(--color-marigold-600)" /> Shop location and service area
        </h2>
        <AddressSearch
          onPick={(r) =>
            setForm({
              ...form,
              location: { lat: r.lat, lng: r.lng },
              address: form.address || r.label.split(',').slice(0, 3).join(','),
            })
          }
        />
        <div className="form-grid">
          <label>
            Shop address
            <input required minLength={5} value={form.address} onChange={set('address')} />
          </label>
          <label>
            Service radius (km)
            <input type="number" min={1} max={100} value={form.serviceRadiusKm} onChange={set('serviceRadiusKm')} />
          </label>
        </div>
        {form.location && <small className="good">Location set</small>}
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">
          <FileCheck size={17} color="var(--color-marigold-600)" /> KYC documents (private, only our team can see them)
        </h2>
        <div className="form-grid">
          <label>
            PAN
            <input
              value={form.pan}
              onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
              placeholder="ABCDE1234F"
            />
          </label>
          <label>
            GSTIN (optional)
            <input
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              placeholder="08ABCDE1234F1Z5"
            />
          </label>
        </div>
        <div className="kyc-grid">
          {KYC_FIELDS.map((f) => (
            <div key={f.kind}>
              <p className="small strong">
                {f.label} {f.required && <span className="warn">*</span>}
              </p>
              <PhotoUploader
                purpose="kyc"
                accept={KYC_ACCEPT}
                max={2}
                label="Upload"
                value={docs[f.kind] || []}
                onChange={(files) => setDocs({ ...docs, [f.kind]: files })}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">
          <Wallet size={17} color="var(--color-marigold-600)" /> Payout details
        </h2>
        <div className="form-grid">
          <label>
            UPI id
            <input value={form.upiId} onChange={set('upiId')} placeholder="shopname@okhdfc" />
          </label>
          <label>
            Bank account (last 4 digits)
            <input pattern="\d{4}" maxLength={4} value={form.bankLast4} onChange={set('bankLast4')} />
          </label>
        </div>
      </div>

      <button
        type="submit"
        className="btn-primary"
        disabled={submitting}
        style={{ justifyContent: 'center', padding: '0.8rem' }}
      >
        <Send size={15} /> {submitting ? 'Sending...' : 'Submit for approval'}
      </button>
    </form>
  );
}
