import { useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { api } from '../services/api';
import { toEditorForm, toListingBody, validateListing } from '../utils/listingForm';
import { ErrorBanner } from './Feedback';
import PhotoUploader from './PhotoUploader';

const PRICE_UNITS = [
  { id: 'per_event', label: 'Per event' },
  { id: 'per_plate', label: 'Per plate' },
  { id: 'per_night', label: 'Per night' },
  { id: 'per_hour', label: 'Per hour' },
];

export default function ListingEditor({ categories, listing, onSaved, onCancel }) {
  const editing = Boolean(listing);
  const [form, setForm] = useState(() => toEditorForm(listing));
  const [images, setImages] = useState(() =>
    (listing?.images ?? []).map((i) => (typeof i === 'string' ? { url: i } : i)),
  );
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) =>
    setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const rental = form.type === 'rental';
  const choices = categories.filter((c) => !c.type || c.type === form.type);

  const setRow = (key, index, field, value) =>
    setForm({ ...form, [key]: form[key].map((row, i) => (i === index ? { ...row, [field]: value } : row)) });
  const addRow = (key, row) => setForm({ ...form, [key]: [...form[key], row] });
  const removeRow = (key, index) => setForm({ ...form, [key]: form[key].filter((_, i) => i !== index) });

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const problem = validateListing(form);
    if (problem) return setError({ message: problem });
    setSaving(true);
    try {
      const body = toListingBody(form, images, { includeType: !editing });
      const saved = editing
        ? await api.patch(`/vendor/listings/${listing.id}`, body)
        : await api.post('/vendor/listings', body);
      if (!editing) {
        setForm(toEditorForm(null));
        setImages([]);
      }
      onSaved(saved);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="panel-box listing-editor mb-0">
      <h2 className="panel-title">
        {editing ? (
          <Save size={16} color="var(--color-marigold-600)" />
        ) : (
          <Plus size={16} color="var(--color-marigold-600)" />
        )}
        {editing ? `Edit ${listing.title}` : 'New listing (goes live after admin review)'}
      </h2>
      {editing && listing.status === 'rejected' && (
        <p className="warn small">Saving changes sends this listing back for review.</p>
      )}
      <ErrorBanner error={error} reveal />

      <div className="form-grid">
        <label>
          Type
          <select
            value={form.type}
            disabled={editing}
            onChange={(e) => setForm({ ...form, type: e.target.value, categoryId: '' })}
          >
            <option value="rental">Rental item</option>
            <option value="service">Service (quote based)</option>
          </select>
        </label>
        <label>
          Category
          <select required value={form.categoryId} onChange={set('categoryId')}>
            <option value="">Choose...</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="span-2">
          Title
          <input required minLength={3} maxLength={120} value={form.title} onChange={set('title')} />
        </label>
        <label className="span-2">
          Description
          <textarea rows={3} value={form.description} onChange={set('description')} />
        </label>
        <label className="span-2">
          Search tags (comma separated)
          <input value={form.tags} onChange={set('tags')} placeholder="wedding, haldi, marigold" />
        </label>
      </div>

      {rental ? (
        <>
          <h3 className="editor-section">Price and stock</h3>
          <div className="form-grid-3">
            <label>
              Units in stock
              <input type="number" min={1} required value={form.quantity} onChange={set('quantity')} />
            </label>
            <label>
              Price per day (₹)
              <input type="number" min={1} required value={form.pricePerDay} onChange={set('pricePerDay')} />
            </label>
            <label>
              Deposit per unit (₹)
              <input type="number" min={0} value={form.depositPerUnit} onChange={set('depositPerUnit')} />
            </label>
            <label>
              Minimum days
              <input type="number" min={1} value={form.minDays} onChange={set('minDays')} />
            </label>
            <label>
              Maximum days
              <input type="number" min={1} max={365} value={form.maxDays} onChange={set('maxDays')} />
            </label>
          </div>

          <h3 className="editor-section">Bulk prices</h3>
          <p className="muted small">Cheaper per-unit prices for big orders, for example 10 or more chairs.</p>
          {form.bulkPricing.map((tier, i) => (
            <div key={i} className="inline-form">
              <label>
                From
                <input
                  type="number"
                  min={2}
                  aria-label="Minimum quantity"
                  value={tier.minQty}
                  onChange={(e) => setRow('bulkPricing', i, 'minQty', e.target.value)}
                />
                units
              </label>
              <label>
                ₹
                <input
                  type="number"
                  min={1}
                  aria-label="Bulk price per day"
                  value={tier.pricePerDay}
                  onChange={(e) => setRow('bulkPricing', i, 'pricePerDay', e.target.value)}
                />
                per day each
              </label>
              <button
                type="button"
                className="danger-icon"
                aria-label="Remove tier"
                onClick={() => removeRow('bulkPricing', i)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {form.bulkPricing.length < 5 && (
            <button
              type="button"
              className="btn-outline small"
              onClick={() => addRow('bulkPricing', { minQty: '', pricePerDay: '' })}
            >
              <Plus size={12} /> Add bulk price
            </button>
          )}

          <h3 className="editor-section">Delivery and setup</h3>
          <div className="form-grid-3">
            <label className="consent">
              <input type="checkbox" checked={form.deliveryAvailable} onChange={set('deliveryAvailable')} /> Doorstep
              delivery
            </label>
            <label>
              Delivery base fee (₹)
              <input
                type="number"
                min={0}
                disabled={!form.deliveryAvailable}
                value={form.deliveryBaseFee}
                onChange={set('deliveryBaseFee')}
              />
            </label>
            <label>
              Extra per km (₹)
              <input
                type="number"
                min={0}
                disabled={!form.deliveryAvailable}
                value={form.deliveryFeePerKm}
                onChange={set('deliveryFeePerKm')}
              />
            </label>
            <label className="consent">
              <input type="checkbox" checked={form.setupAvailable} onChange={set('setupAvailable')} /> On-site setup
            </label>
            <label>
              Setup fee (₹)
              <input
                type="number"
                min={0}
                disabled={!form.setupAvailable}
                value={form.setupFee}
                onChange={set('setupFee')}
              />
            </label>
          </div>

          <h3 className="editor-section">Damage chart (per unit)</h3>
          <p className="muted small">Shown to customers before booking, and used when you report damage.</p>
          <div className="form-grid-3">
            <label>
              Minor damage (₹)
              <input type="number" min={0} value={form.damageMinor} onChange={set('damageMinor')} />
            </label>
            <label>
              Major damage (₹)
              <input type="number" min={0} value={form.damageMajor} onChange={set('damageMajor')} />
            </label>
            <label>
              Lost or destroyed (₹)
              <input type="number" min={0} value={form.damageTotalLoss} onChange={set('damageTotalLoss')} />
            </label>
          </div>
        </>
      ) : (
        <>
          <h3 className="editor-section">Price range and capacity</h3>
          <div className="form-grid-3">
            <label>
              Price from (₹)
              <input type="number" min={1} required value={form.priceFrom} onChange={set('priceFrom')} />
            </label>
            <label>
              Price up to (₹)
              <input type="number" min={1} value={form.priceTo} onChange={set('priceTo')} />
            </label>
            <label>
              Price unit
              <select value={form.priceUnit} onChange={set('priceUnit')}>
                {PRICE_UNITS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Minimum guests
              <input type="number" min={0} value={form.capacityMin} onChange={set('capacityMin')} />
            </label>
            <label>
              Maximum guests
              <input type="number" min={1} value={form.capacityMax} onChange={set('capacityMax')} />
            </label>
          </div>

          <h3 className="editor-section">Packages</h3>
          {form.packages.map((p, i) => (
            <div key={i} className="package-row">
              <input
                aria-label="Package name"
                placeholder="Silver"
                value={p.name}
                onChange={(e) => setRow('packages', i, 'name', e.target.value)}
              />
              <input
                aria-label="Package price"
                type="number"
                min={0}
                placeholder="Price ₹"
                value={p.price}
                onChange={(e) => setRow('packages', i, 'price', e.target.value)}
              />
              <input
                aria-label="Package includes"
                placeholder="What is included, comma separated"
                value={p.includes}
                onChange={(e) => setRow('packages', i, 'includes', e.target.value)}
              />
              <button
                type="button"
                className="danger-icon"
                aria-label="Remove package"
                onClick={() => removeRow('packages', i)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {form.packages.length < 10 && (
            <button
              type="button"
              className="btn-outline small"
              onClick={() => addRow('packages', { name: '', price: '', includes: '' })}
            >
              <Plus size={12} /> Add package
            </button>
          )}
        </>
      )}

      <h3 className="editor-section">Photos (up to 8)</h3>
      <PhotoUploader purpose="listing" value={images} onChange={setImages} max={8} label="Listing photos" />

      <div className="action-row">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? 'Saving...' : editing ? 'Save changes' : 'Submit for review'}
        </button>
        {onCancel && (
          <button type="button" className="btn-outline" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
