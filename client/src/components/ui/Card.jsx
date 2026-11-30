export default function Card({ className = '', ...props }) {
  return <div className={`panel-box ${className}`} {...props} />;
}
