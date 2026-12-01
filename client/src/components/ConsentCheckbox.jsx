export default function ConsentCheckbox({ checked, onChange, purpose }) {
  return (
    <label className="consent">
      <input type="checkbox" checked={checked} onChange={onChange} required />
      <span>
        I agree to the Utsav Rent{' '}
        <a href="/terms" target="_blank" rel="noreferrer">
          terms
        </a>{' '}
        and{' '}
        <a href="/privacy" target="_blank" rel="noreferrer">
          privacy policy
        </a>
        , and consent to my data being used to {purpose}, as required by India's Digital Personal Data Protection Act,
        2023.
      </span>
    </label>
  );
}
