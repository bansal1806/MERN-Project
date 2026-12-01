import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import Modal from './ui/Modal';

function Count({ value, className = '' }) {
  if (!value) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-maroon-700 px-1.5 text-xs font-bold text-on-dark ${className}`}
    >
      <span aria-hidden="true">{value > 99 ? '99+' : value}</span>
      <span className="sr-only">{`, ${value} waiting`}</span>
    </span>
  );
}

function SectionLinks({ groups, active, counts, pathFor, onNavigate }) {
  return groups.map((group) => (
    <div key={group.title} className="mt-5 first:mt-0 lg:mt-3">
      <p className="mb-1.5 px-3 text-xs lg:mb-0.5 font-bold tracking-wide text-ink-muted">{group.title}</p>
      <ul className="flex flex-col gap-0.5 lg:gap-0">
        {group.items.map(({ id, label, icon: Icon }) => {
          const current = id === active;
          return (
            <li key={id}>
              <Link
                to={pathFor(id)}
                onClick={onNavigate}
                aria-current={current ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors lg:min-h-9 ${
                  current ? 'bg-maroon-800 font-semibold text-on-dark' : 'font-medium text-ink-soft hover:bg-sand-100'
                }`}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                <Count value={counts[id]} className={current ? 'ring-1 ring-on-dark' : ''} />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

export default function DashboardLayout({
  name,
  title,
  subtitle,
  status,
  basePath,
  homeId,
  groups,
  quickIds,
  active,
  counts = {},
  children,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const sidebarRef = useRef(null);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    const current = sidebar.querySelector('[aria-current="page"]').getBoundingClientRect();
    const box = sidebar.getBoundingClientRect();
    if (current.bottom > box.bottom) sidebar.scrollTop += current.bottom - box.bottom + 12;
    if (current.top < box.top) sidebar.scrollTop -= box.top - current.top + 12;
  }, [active]);

  const items = groups.flatMap((group) => group.items);
  const section = items.find((item) => item.id === active);
  const quickItems = quickIds.map((id) => items.find((item) => item.id === id));
  const hiddenCount = items
    .filter((item) => !quickIds.includes(item.id))
    .reduce((sum, item) => sum + (counts[item.id] ?? 0), 0);
  const pathFor = (id) => (id === homeId ? basePath : `${basePath}/${id}`);

  const onNavigate = () => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  };

  const identity = (
    <div className="flex flex-col items-start gap-1.5">
      <p className="font-display text-lg leading-tight font-semibold text-maroon-900">{title}</p>
      {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
      {status}
    </div>
  );

  const links = (
    <SectionLinks groups={groups} active={active} counts={counts} pathFor={pathFor} onNavigate={onNavigate} />
  );

  const marketplaceLink = (
    <Link
      to="/browse"
      onClick={onNavigate}
      className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-soft hover:bg-sand-100"
    >
      <ArrowUpRight size={18} aria-hidden="true" /> View marketplace
    </Link>
  );

  return (
    <div className="dashboard grid grid-cols-[minmax(0,1fr)] gap-8 pb-20 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:pb-0">
      <aside
        ref={sidebarRef}
        className="sticky top-22 hidden max-h-[calc(100dvh-6.5rem)] self-start overflow-y-auto rounded-2xl border border-line bg-surface p-3 shadow-soft lg:block"
      >
        <div className="mb-3 border-b border-line px-3 pt-1 pb-3">{identity}</div>
        <nav aria-label={`${name} menu`}>{links}</nav>
      </aside>

      <section aria-labelledby="dashboard-heading" className="min-w-0">
        <header className="mb-6">
          <p className="mb-1 text-sm font-semibold text-marigold-700 lg:hidden">{title}</p>
          <h1 id="dashboard-heading">{section.label}</h1>
          <p className="mt-1 text-sm text-ink-muted">{section.description}</p>
        </header>
        {children}
      </section>

      <nav
        aria-label={`${name} quick menu`}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-lift lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {quickItems.map(({ id, label, shortLabel, icon: Icon }) => {
            const current = id === active;
            return (
              <li key={id}>
                <Link
                  to={pathFor(id)}
                  onClick={onNavigate}
                  aria-current={current ? 'page' : undefined}
                  className={`relative flex h-16 flex-col items-center justify-center gap-1 border-t-3 text-xs ${
                    current
                      ? 'border-marigold-600 font-bold text-maroon-900'
                      : 'border-transparent font-medium text-ink-muted'
                  }`}
                >
                  <Icon size={20} aria-hidden="true" />
                  {shortLabel ?? label}
                  <Count value={counts[id]} className="absolute top-1 left-1/2 ml-1.5" />
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
              className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 border-t-3 text-xs ${
                quickIds.includes(active)
                  ? 'border-transparent font-medium text-ink-muted'
                  : 'border-marigold-600 font-bold text-maroon-900'
              }`}
            >
              <Menu size={20} aria-hidden="true" />
              More
              <Count value={hiddenCount} className="absolute top-1 left-1/2 ml-1.5" />
            </button>
          </li>
        </ul>
      </nav>

      {menuOpen && (
        <Modal title={`${name} menu`} onClose={() => setMenuOpen(false)} className="dashboard-menu">
          <div className="mb-4 flex items-start justify-between gap-4 border-b border-line pb-4">
            {identity}
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-sand-100"
            >
              <X size={20} />
            </button>
          </div>
          <nav aria-label={`All ${name.toLowerCase()} pages`}>{links}</nav>
          <div className="mt-4 border-t border-line pt-3">{marketplaceLink}</div>
        </Modal>
      )}
    </div>
  );
}
