import { useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { api } from '../services/api';

export default function AddressSearch({ onPick, placeholder = 'Search an area in Jaipur, e.g. Malviya Nagar' }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const search = async () => {
    if (query.trim().length < 3) return;
    setBusy(true);
    setMessage('');
    try {
      const data = await api.get('/geocode', { q: query });
      setResults(data.results);
      if (!data.results.length) setMessage('No matches. Try a nearby landmark or area name.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="address-search">
      <div className="address-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              search();
            }
          }}
          placeholder={placeholder}
        />
        <button type="button" className="btn-dark" onClick={search} disabled={busy}>
          <Search size={14} /> {busy ? 'Searching' : 'Find'}
        </button>
      </div>
      {message && <small className="muted">{message}</small>}
      {results.map((r) => (
        <button
          type="button"
          key={`${r.lat},${r.lng}`}
          className="address-result"
          onClick={() => {
            onPick(r);
            setResults([]);
            setQuery(r.label.split(',').slice(0, 3).join(','));
          }}
        >
          <MapPin size={13} /> {r.label}
        </button>
      ))}
    </div>
  );
}
