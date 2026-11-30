import { useState } from 'react';
import Button from './Button';
import Field from './Field';
import Modal from './Modal';

export default function AskDialog({ request, onAnswer }) {
  const { title, message, label, minLength = 0, confirmLabel = 'Confirm', cancelLabel = 'Go back', danger } = request;
  const asksForText = Boolean(label);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const cancel = () => onAnswer(asksForText ? null : false);

  const submit = (event) => {
    event.preventDefault();
    if (!asksForText) return onAnswer(true);
    const value = text.trim();
    if (value.length < minLength) return setError(`Please write at least ${minLength} characters.`);
    onAnswer(value);
  };

  return (
    <Modal title={title} onClose={cancel} className="modal-card">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2>{title}</h2>
        {message && <p className="muted">{message}</p>}
        {asksForText && (
          <Field
            as="textarea"
            rows={3}
            maxLength={300}
            label={minLength ? label : `${label} (optional)`}
            value={text}
            error={error}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
          />
        )}
        <div className="modal-actions">
          <Button variant="secondary" onClick={cancel}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
