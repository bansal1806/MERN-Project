import { useState } from 'react';
import { Copy } from 'lucide-react';
import Button from './ui/Button';
import Modal from './ui/Modal';

export default function VendorCredentials({ businessName, credentials, onClose }) {
  const [copyResult, setCopyResult] = useState('');
  const loginPage = `${window.location.origin}/auth`;

  const copy = async () => {
    const text = [
      'Your Utsav Rent vendor login',
      `Login page: ${loginPage}`,
      `Email: ${credentials.email}`,
      `Temporary password: ${credentials.password}`,
      'You will choose your own password when you first log in.',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult('Login details copied.');
    } catch {
      setCopyResult('Could not copy. Select the details above and copy them yourself.');
    }
  };

  return (
    <Modal title="Vendor login details" onClose={onClose} className="modal-card">
      <h2>Login details for {businessName}</h2>
      <p className="warn">
        This password is shown only once. Send it personally to the vendor before closing this window.
      </p>
      <dl className="credentials">
        <dt>Login page</dt>
        <dd>{loginPage}</dd>
        <dt>Email</dt>
        <dd>{credentials.email}</dd>
        <dt>Temporary password</dt>
        <dd>
          <code>{credentials.password}</code>
        </dd>
      </dl>
      <p className="small muted">The vendor must choose their own password when they first log in.</p>
      <p className="small strong" role="status">
        {copyResult}
      </p>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
        <Button onClick={copy}>
          <Copy size={14} /> Copy details
        </Button>
      </div>
    </Modal>
  );
}
