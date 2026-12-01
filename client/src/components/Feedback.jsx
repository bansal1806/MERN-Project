import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import Button from './ui/Button';
import Card from './ui/Card';

export function ErrorBanner({ error, onRetry, reveal = false }) {
  const ref = useRef(null);

  useEffect(() => {
    if (error && reveal) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error, reveal]);

  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message;
  return (
    <div ref={ref} role="alert" className="banner banner-error">
      <AlertCircle size={15} />
      <span style={{ flex: 1 }}>{message}</span>
      {onRetry && (
        <Button variant="secondary" className="small" onClick={onRetry}>
          <RefreshCw size={13} /> Retry
        </Button>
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
    <Card className="loading-box" aria-busy="true">
      <Loader2 size={18} className="spin" /> {label}
    </Card>
  );
}

export function Empty({ title, children }) {
  return (
    <Card className="empty-box">
      <Inbox size={34} color="var(--color-ink-muted)" />
      <p style={{ fontWeight: 700 }}>{title}</p>
      {children && <div style={{ fontSize: '0.8rem', color: 'var(--color-ink-muted)' }}>{children}</div>}
    </Card>
  );
}

export function StatusPill({ status }) {
  const tone = ['cancelled', 'disputed', 'rejected', 'suspended', 'failed'].includes(status)
    ? 'bad'
    : ['completed', 'active', 'approved', 'success', 'confirmed', 'account_created'].includes(status)
      ? 'good'
      : 'wait';
  return <span className={`pill pill-${tone}`}>{String(status || '').replaceAll('_', ' ')}</span>;
}
