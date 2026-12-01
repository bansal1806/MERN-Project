import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, MapPin, Building2, Trash2, Plus, KeyRound, Wallet } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { useUi } from '../hooks/useUi';
import { api } from '../services/api';
import { valueOrRemove } from '../utils/changes';
import { rupees } from '../utils/format';
import { ErrorBanner, Loading } from '../components/Feedback';
import AddressSearch from '../components/AddressSearch';
import PhotoUploader from '../components/PhotoUploader';

const ORG_TYPES = ['college', 'society', 'company', 'planner'];

function ProfileForm({ me, onSaved }) {
  const [form, setForm] = useState({
    name: me.name || '',
    phone: me.phone || '',
  });
  const [avatar, setAvatar] = useState(me.avatarUrl ? [{ url: me.avatarUrl }] : []);
  const [error, setError] = useState(null);
  const { toast } = useUi();

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api.patch('/users/me', {
        name: form.name,
        phone: valueOrRemove(form.phone.trim(), me.phone),
        avatarUrl: valueOrRemove(avatar[0]?.url, me.avatarUrl),
      });
      toast('Profile updated');
      onSaved();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={save} className="panel-box mb-0">
      <h1 className="panel-title big">
        <User size={19} color="var(--color-marigold-600)" /> Account
      </h1>
      <ErrorBanner error={error} reveal />
      <PhotoUploader
        purpose="avatar"
        value={avatar}
        onChange={(files) => setAvatar(files.slice(-1))}
        max={1}
        label="Profile photo"
      />
      <div className="form-grid" style={{ marginTop: '0.75rem' }}>
        <label>
          Full name
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label>
          Email
          <input value={me.email} disabled />
        </label>
        <label>
          Mobile
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="98290 12345"
          />
        </label>
        <label>
          <span>
            <Wallet size={13} /> Utsav credit
          </span>
          <input value={rupees(me.creditBalance)} disabled />
        </label>
      </div>
      <button type="submit" className="btn-primary" style={{ marginTop: '1rem' }}>
        Save profile
      </button>
    </form>
  );
}

function Addresses({ me, onSaved }) {
  const [draft, setDraft] = useState({
    label: 'Home',
    line1: '',
    pincode: '',
    location: null,
  });
  const [error, setError] = useState(null);

  const toInput = (a) => ({
    label: a.label,
    line1: a.line1,
    city: a.city,
    pincode: a.pincode || undefined,
    location: a.location ? { lng: a.location.coordinates[0], lat: a.location.coordinates[1] } : undefined,
  });

  const saveList = async (list) => {
    setError(null);
    try {
      await api.patch('/users/me', { addresses: list });
      onSaved();
      return true;
    } catch (err) {
      setError(err);
      return false;
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (!draft.location) {
      setError({ message: 'Search and pick the area on the map so delivery and distance work.' });
      return;
    }
    const ok = await saveList([...me.addresses.map(toInput), { ...draft, pincode: draft.pincode || undefined }]);
    if (ok) setDraft({ label: 'Venue', line1: '', pincode: '', location: null });
  };

  return (
    <div className="panel-box mb-0">
      <h2 className="panel-title">
        <MapPin size={17} color="var(--color-marigold-600)" /> Event venues and addresses
      </h2>
      <ErrorBanner error={error} reveal />
      <form onSubmit={add} className="address-form">
        <AddressSearch
          onPick={(r) =>
            setDraft({
              ...draft,
              location: { lat: r.lat, lng: r.lng },
              line1: draft.line1 || r.label.split(',').slice(0, 2).join(','),
            })
          }
        />
        <div className="form-grid">
          <label>
            Label
            <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
          </label>
          <label>
            Street address
            <input
              required
              minLength={3}
              value={draft.line1}
              onChange={(e) => setDraft({ ...draft, line1: e.target.value })}
            />
          </label>
          <label>
            PIN code
            <input
              pattern="\d{6}"
              value={draft.pincode}
              onChange={(e) => setDraft({ ...draft, pincode: e.target.value })}
              placeholder="302017"
            />
          </label>
        </div>
        <button type="submit" className="btn-dark">
          <Plus size={14} /> Add address {draft.location ? '(location set)' : ''}
        </button>
      </form>

      {me.addresses.map((addr) => (
        <div key={addr.id} className="list-row">
          <span>
            <strong>{addr.label}:</strong> {addr.line1}
            {addr.pincode ? `, ${addr.pincode}` : ''} {addr.location ? '📍' : ''}
          </span>
          <button
            type="button"
            className="danger-icon"
            aria-label="Delete address"
            onClick={() => saveList(me.addresses.filter((a) => a.id !== addr.id).map(toInput))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

function OrganisationForm() {
  const load = useCallback(
    () => api.get('/organisations/me').catch((err) => (err.status === 404 ? null : Promise.reject(err))),
    [],
  );
  const org = useResource(load);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const { toast } = useUi();

  if (org.loading) return null;
  const current = form ?? {
    name: org.data?.name || '',
    type: org.data?.type || 'college',
    gstin: org.data?.gstin || '',
    billingAddress: org.data?.billingAddress || '',
    billingEmail: org.data?.billingEmail || '',
  };

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    const body = Object.fromEntries(
      Object.entries(current).map(([key, value]) => [key, valueOrRemove(value.trim(), org.data?.[key])]),
    );
    try {
      if (org.data) await api.patch('/organisations/me', body);
      else await api.post('/organisations', body);
      toast('Organisation saved. GST invoices will use these details.');
      org.reload();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={save} className="panel-box mb-0">
      <h2 className="panel-title">
        <Building2 size={17} color="var(--color-marigold-600)" /> Organiser profile (college, society, company)
      </h2>
      <ErrorBanner error={error || org.error} reveal={Boolean(error)} />
      <div className="form-grid">
        <label>
          Organisation name
          <input required value={current.name} onChange={(e) => setForm({ ...current, name: e.target.value })} />
        </label>
        <label>
          Type
          <select value={current.type} onChange={(e) => setForm({ ...current, type: e.target.value })}>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          GSTIN
          <input
            value={current.gstin}
            onChange={(e) => setForm({ ...current, gstin: e.target.value.toUpperCase() })}
            placeholder="08ABCDE1234F1Z5"
          />
        </label>
        <label>
          Billing email
          <input
            type="email"
            value={current.billingEmail}
            onChange={(e) => setForm({ ...current, billingEmail: e.target.value })}
          />
        </label>
        <label className="span-2">
          Billing address
          <input
            value={current.billingAddress}
            onChange={(e) => setForm({ ...current, billingAddress: e.target.value })}
          />
        </label>
      </div>
      <button type="submit" className="btn-primary" style={{ marginTop: '1rem' }}>
        {org.data ? 'Update organisation' : 'Create organisation'}
      </button>
    </form>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState(null);
  const { toast } = useUi();

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const data = await api.patch('/users/me/password', form);
      toast(data.message);
      setForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={save} className="panel-box mb-0">
      <h2 className="panel-title">
        <KeyRound size={17} color="var(--color-marigold-600)" /> Change password
      </h2>
      <ErrorBanner error={error} reveal />
      <div className="form-grid">
        <label>
          Current password
          <input
            type="password"
            required
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
          />
        </label>
        <label>
          New password
          <input
            type="password"
            required
            minLength={8}
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
          />
        </label>
      </div>
      <button type="submit" className="btn-dark" style={{ marginTop: '1rem' }}>
        Change password
      </button>
    </form>
  );
}

export default function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const { ask } = useUi();
  const navigate = useNavigate();
  const load = useCallback(() => api.get('/users/me'), []);
  const me = useResource(load);
  const [deleteError, setDeleteError] = useState(null);

  const handleDelete = async () => {
    const sure = await ask({
      title: 'Delete your account?',
      message: 'This removes your personal data and cannot be undone.',
      confirmLabel: 'Delete account',
      cancelLabel: 'Keep account',
      danger: true,
    });
    if (!sure) return;
    setDeleteError(null);
    try {
      await api.delete('/users/me');
      await logout();
      navigate('/auth');
    } catch (err) {
      setDeleteError(err);
    }
  };

  const onSaved = () => {
    me.reload();
    refreshUser().catch(() => {});
  };

  if (me.loading) return <Loading label="Loading your profile..." />;
  if (me.error) return <ErrorBanner error={me.error} onRetry={me.reload} />;

  return (
    <div className="stack" style={{ maxWidth: '820px', margin: '0 auto' }}>
      <ProfileForm key={me.data.updatedAt} me={me.data} onSaved={onSaved} />
      <Addresses me={me.data} onSaved={onSaved} />
      {user.role === 'customer' && <OrganisationForm />}
      <PasswordForm />
      <div className="panel-box danger-zone mb-0">
        <div>
          <h3>Delete account (DPDP Act)</h3>
          <p>Removes your name, email, phone and addresses. Past bookings stay for the records the law requires.</p>
          <ErrorBanner error={deleteError} reveal />
        </div>
        <button type="button" onClick={handleDelete} className="btn-danger">
          Delete my account
        </button>
      </div>
    </div>
  );
}
