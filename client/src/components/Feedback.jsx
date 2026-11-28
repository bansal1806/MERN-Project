import { AlertCircle, CheckCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';

export function ErrorBanner({ error, onRetry }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message;
  return (
    <div role="alert" className="banner banner-error">
      <AlertCircle size={15} />
      <span style={{ flex: 1 }}>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="link-button">
          <RefreshCw size={13} /> Retry
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message }) {
  if (!message) return null;
  return (
    <div role="status" className="banner banner-success">
      <CheckCircle size={15} /> {message}
    </div>
  );
}

export function Loading({ label = 'Loading...' }) {
  return (
    <div className="panel-box loading-box" aria-busy="true">
      <Loader2 size={18} className="spin" /> {label}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="panel-box empty-box">
      <Inbox size={34} color="#94a3b8" />
      <p style={{ fontWeight: 700 }}>{title}</p>
      {children && <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{children}</div>}
    </div>
  );
}

export function StatusPill({ status }) {
  const tone = ['cancelled', 'disputed', 'rejected', 'suspended', 'failed'].includes(status)
    ? 'bad'
    : ['completed', 'active', 'approved', 'success', 'confirmed'].includes(status)
      ? 'good'
      : 'wait';
  return <span className={`pill pill-${tone}`}>{String(status || '').replaceAll('_', ' ')}</span>;
}
