import { useCallback, useState } from 'react';
import { Scale, X, Send } from 'lucide-react';
import { api } from '../services/api';
import { useResource } from '../hooks/useResource';
import { rupees, statusLabel } from '../utils/format';
import { ErrorBanner, Loading, StatusPill } from './Feedback';
import PhotoUploader from './PhotoUploader';
import Modal from './ui/Modal';

function Files({ urls }) {
  if (!urls?.length) return null;
  return (
    <div className="photo-strip">
      <div>
        {urls.map((url) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            <img src={url} alt="Evidence" />
          </a>
        ))}
      </div>
    </div>
  );
}

export default function DisputePanel({ bookingId, title, onClose }) {
  const load = useCallback(() => api.get(`/bookings/${bookingId}/dispute`), [bookingId]);
  const dispute = useResource(load);
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      await api.post(`/disputes/${dispute.data.id}/responses`, {
        message,
        files: files.map((f) => f.url).filter(Boolean),
      });
      setMessage('');
      setFiles([]);
      dispute.reload();
    } catch (err) {
      setError(err);
    } finally {
      setSending(false);
    }
  };

  const d = dispute.data;

  return (
    <Modal title={title} onClose={onClose} className="modal-card dispute-card">
      <div className="booking-head">
        <h3 className="panel-title mb-0">
          <Scale size={17} color="var(--color-marigold-600)" /> {title}
        </h3>
        <button type="button" className="danger-icon" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <ErrorBanner error={dispute.error || error} reveal />
      {dispute.loading ? (
        <Loading />
      ) : (
        d && (
          <>
            <p>
              <StatusPill status={d.status} /> <strong>{statusLabel(d.reason)}</strong> raised by the {d.raisedByRole}
              {d.claimAmount > 0 && ` • claim ${rupees(d.claimAmount)}`}
            </p>
            {d.evidence?.length > 0 && <p className="small strong">Evidence</p>}
            <Files urls={d.evidence} />
            <p className="small strong">Messages</p>
            {d.decision?.at && (
              <div className="banner banner-info">
                Decision: customer gets {rupees(d.decision.customerShare)}, vendor gets {rupees(d.decision.vendorShare)}
                {d.decision.note ? ` — ${d.decision.note}` : ''}
              </div>
            )}
            <div className="dispute-thread">
              {d.responses.length === 0 && <p className="muted">No messages yet.</p>}
              {d.responses.map((r, i) => (
                <div key={`${r.at}-${i}`} className={`chat-bubble ${r.role === d.viewerRole ? 'mine' : ''}`}>
                  <small className="muted">
                    {r.by?.name || r.role} ({r.role}) • {new Date(r.at).toLocaleString('en-IN')}
                  </small>
                  <p>{r.message}</p>
                  <Files urls={r.files} />
                </div>
              ))}
            </div>
            {d.status === 'open' && d.viewerRole !== 'admin' && (
              <form onSubmit={send} className="stack">
                <textarea
                  required
                  rows={2}
                  placeholder="Add your side of the story for the admin"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <PhotoUploader purpose="dispute" value={files} onChange={setFiles} max={10} label="Add photos" />
                <button type="submit" className="btn-primary" disabled={sending}>
                  <Send size={14} /> {sending ? 'Sending...' : 'Send to admin'}
                </button>
              </form>
            )}
            {d.status === 'open' && d.viewerRole !== 'admin' && (
              <small className="muted">An admin reviews the photos and decides within 72 hours.</small>
            )}
          </>
        )
      )}
    </Modal>
  );
}
