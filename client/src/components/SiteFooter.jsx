import { Link } from 'react-router-dom';

const LINKS = [
  { to: '/browse', label: 'Browse' },
  { to: '/auth?role=vendor&mode=register', label: 'Become a vendor' },
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
];

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <p className="site-footer-name">Utsav Rent</p>
          <p>Decor rentals and event services in Jaipur.</p>
        </div>
        <nav aria-label="Footer">
          <ul>
            {LINKS.map(({ to, label }) => (
              <li key={to}>
                <Link to={to}>{label}</Link>
              </li>
            ))}
            <li>
              <a href="https://github.com/bansal1806/MERN-Project" target="_blank" rel="noreferrer">
                Project on GitHub
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <p className="site-footer-note">
        Utsav Rent is a student project for CS1237 by Shourya Bansal and Mahim. Payments run in test mode, so no real
        money is taken.
      </p>
    </footer>
  );
}
