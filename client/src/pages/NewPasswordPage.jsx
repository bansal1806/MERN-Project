import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useUi } from '../hooks/useUi';
import { ErrorBanner } from '../components/Feedback';

export default function NewPasswordPage() {
  const { user, saveSession } = useAuth();
  const { toast } = useUi();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', repeat: '' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    const { currentPassword, newPassword, repeat } = form;
    if (newPassword !== repeat) return setError('The new passwords do not match.');
    setError(null);
    setSaving(true);
    try {
      await api.patch('/users/me/password', { currentPassword, newPassword });
      toast('Your new password is saved.');
      saveSession({ ...user, mustChangePassword: false });
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="panel-box stack auth-card">
      <h1 className="panel-title big mb-0">
        <KeyRound size={20} color="var(--color-marigold-600)" /> Choose a new password
      </h1>
      <p className="muted">
        Welcome, {user.name}. You logged in with a temporary password. Choose your own to continue.
      </p>
      <ErrorBanner error={error} />
      <input type="email" autoComplete="username" value={user.email ?? ''} readOnly hidden />
      <label>
        Temporary password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={form.currentPassword}
          onChange={set('currentPassword')}
        />
      </label>
      <label>
        New password
        <input
          type="password"
          required
          minLength={8}
          maxLength={100}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={form.newPassword}
          onChange={set('newPassword')}
        />
      </label>
      <label>
        Repeat new password
        <input type="password" required autoComplete="new-password" value={form.repeat} onChange={set('repeat')} />
      </label>
      <button type="submit" className="btn-primary wide" disabled={saving}>
        {saving ? 'Saving...' : 'Save and continue'}
      </button>
    </form>
  );
}
