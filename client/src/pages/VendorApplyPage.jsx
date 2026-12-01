import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { CheckCircle, Send, Store } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { homeFor } from '../utils/home';
import { VENDOR_TYPES } from '../utils/constants';
import { ErrorBanner } from '../components/Feedback';
import ConsentCheckbox from '../components/ConsentCheckbox';

const EMPTY_FORM = {
  name: '',
  businessName: '',
  email: '',
  phone: '',
  vendorType: [],
  address: '',
  description: '',
  consent: false,
};

const STEPS = [
  'Send us your business details.',
  'We review them and contact you.',
  'If it is a good fit, we personally send you your login details.',
  'Log in, choose a new password and upload your documents for approval.',
];

function Sent({ businessName }) {
  return (
    <div className="panel-box apply-sent" role="status">
      <CheckCircle size={40} color="var(--color-success-700)" aria-hidden="true" />
      <h1>Application received</h1>
      <p>
        Thank you. We will review the details for <strong>{businessName}</strong> and contact you by phone or email.
      </p>
      <p className="muted">You do not have an account yet. We will personally send your login details if we approve.</p>
      <Link to="/browse" className="btn-primary">
        Browse decor
      </Link>
    </div>
  );
}

export default function VendorApplyPage() {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  if (user && user.role !== 'customer') return <Navigate to={homeFor(user)} replace />;
  if (sent) return <Sent businessName={form.businessName} />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const toggleType = (id) =>
    setForm({
      ...form,
      vendorType: form.vendorType.includes(id) ? form.vendorType.filter((t) => t !== id) : [...form.vendorType, id],
    });

  const submit = async (e) => {
    e.preventDefault();
    if (form.vendorType.length === 0) return setError('Choose at least one thing you offer.');
    setError(null);
    setSending(true);
    try {
      await api.post('/vendors/applications', { ...form, description: form.description || undefined });
      setSent(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="stack apply-page">
      <div className="panel-box mb-0">
        <h1 className="panel-title big">
          <Store size={20} color="var(--color-marigold-600)" /> Become a vendor
        </h1>
        <ol className="apply-steps">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">Your details</h2>
        <div className="form-grid">
          <label>
            Full name
            <input required maxLength={80} autoComplete="name" value={form.name} onChange={set('name')} />
          </label>
          <label>
            Mobile number
            <input
              type="tel"
              required
              autoComplete="tel"
              placeholder="98290 12345"
              value={form.phone}
              onChange={set('phone')}
            />
          </label>
          <label className="span-2">
            Email address
            <input type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
          </label>
        </div>
        <p className="small muted apply-hint">
          This email will be your vendor login. If you already have a customer account, use a different email and mobile
          number here.
        </p>
      </div>

      <div className="panel-box mb-0">
        <h2 className="panel-title">Your business</h2>
        <div className="form-grid">
          <label className="span-2">
            Business name
            <input
              required
              minLength={2}
              maxLength={120}
              autoComplete="organization"
              value={form.businessName}
              onChange={set('businessName')}
            />
          </label>
          <label className="span-2">
            Business address
            <input
              required
              minLength={5}
              maxLength={300}
              placeholder="Area and city, for example Raja Park, Jaipur"
              value={form.address}
              onChange={set('address')}
            />
          </label>
          <label className="span-2">
            About your business (optional)
            <textarea
              rows={3}
              maxLength={1000}
              placeholder="What you rent out, years in business, areas you serve..."
              value={form.description}
              onChange={set('description')}
            />
          </label>
        </div>
        <p id="apply-types" className="small strong apply-hint">
          What do you offer?
        </p>
        <div className="chip-row" role="group" aria-labelledby="apply-types">
          {VENDOR_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              aria-pressed={form.vendorType.includes(type.id)}
              className={`chip ${form.vendorType.includes(type.id) ? 'active' : ''}`}
              onClick={() => toggleType(type.id)}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel-box mb-0 stack">
        <ConsentCheckbox
          checked={form.consent}
          onChange={(e) => setForm({ ...form, consent: e.target.checked })}
          purpose="review my application, contact me and set up a vendor account"
        />
        <ErrorBanner error={error} />
        <button type="submit" className="btn-primary wide" disabled={sending}>
          <Send size={15} /> {sending ? 'Sending...' : 'Send application'}
        </button>
        <p className="small text-center">
          Already a vendor? <Link to="/auth">Log in</Link>
        </p>
      </div>
    </form>
  );
}
