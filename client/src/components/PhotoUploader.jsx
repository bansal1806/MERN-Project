import { useState } from 'react';
import { Camera, X } from 'lucide-react';
import { api } from '../services/api';
import { ErrorBanner } from './Feedback';

export default function PhotoUploader({
  purpose = 'listing',
  value = [],
  onChange,
  min = 0,
  max = 8,
  accept = 'image/jpeg,image/png,image/webp',
  label = 'Add photos',
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const pick = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, max - value.length);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await api.upload(files, purpose);
      onChange([...value, ...uploaded]);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="uploader">
      <ErrorBanner error={error} />
      <div className="uploader-grid">
        {value.map((file, index) => (
          <div key={file.url || file.fileKey || index} className="uploader-thumb">
            {file.url ? (
              <img src={file.url} alt={file.name || 'Uploaded'} />
            ) : (
              <span className="muted">{file.name || 'Document'}</span>
            )}
            <button type="button" onClick={() => onChange(value.filter((_, i) => i !== index))} aria-label="Remove">
              <X size={12} />
            </button>
          </div>
        ))}
        {value.length < max && (
          <label className="uploader-add">
            <Camera size={18} />
            <span>{busy ? 'Uploading...' : label}</span>
            <input type="file" multiple accept={accept} onChange={pick} disabled={busy} hidden />
          </label>
        )}
      </div>
      {min > 0 && (
        <small className={value.length >= min ? 'muted' : 'warn'}>
          {value.length}/{min} required photos
        </small>
      )}
    </div>
  );
}
