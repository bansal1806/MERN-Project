const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-outline',
  danger: 'btn-danger-soft',
};

export default function Button({ variant = 'primary', type = 'button', className = '', ...props }) {
  return <button type={type} className={`${VARIANTS[variant]} ${className}`} {...props} />;
}
