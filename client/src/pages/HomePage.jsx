import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Calendar, MapPin, ShoppingCart, Check, Star } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useResource } from '../hooks/useResource';
import { api, apiList } from '../services/api';
import { imageOf, rupees } from '../utils/format';
import { JAIPUR_CENTER } from '../utils/constants';
import { Empty, ErrorBanner, Loading } from '../components/Feedback';

export default function HomePage() {
  const { user } = useAuth();
  const { addItem } = useCart();
  const [category, setCategory] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [query, setQuery] = useState('');
  const [dates, setDates] = useState({ startDate: '', endDate: '' });
  const [sort, setSort] = useState('distance');
  const [addedId, setAddedId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchTerm.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const home = user?.addresses?.find((a) => a.location)?.location?.coordinates;
  const lng = home ? home[0] : JAIPUR_CENTER.lng;
  const lat = home ? home[1] : JAIPUR_CENTER.lat;

  const loadCategories = useCallback(() => api.get('/categories'), []);
  const categories = useResource(loadCategories, []);

  const hasDates = Boolean(dates.startDate && dates.endDate);
  const loadListings = useCallback(
    () =>
      apiList('/listings', {
        query: {
          q: query,
          category,
          lat,
          lng,
          radiusKm: 25,
          sort,
          limit: 48,
          startDate: hasDates ? dates.startDate : undefined,
          endDate: hasDates ? dates.endDate : undefined,
        },
      }),
    [query, category, lat, lng, sort, hasDates, dates.startDate, dates.endDate],
  );
  const listings = useResource(loadListings, { items: [], meta: {} });

  const handleAdd = (item) => {
    addItem({ ...item, image: imageOf(item) });
    setAddedId(item.id);
    setTimeout(() => setAddedId(null), 900);
  };

  const topLevel = categories.data.filter((c) => !c.parentId);

  return (
    <div>
      {!user && (
        <div className="banner banner-info">
          <span style={{ flex: 1 }}>
            Sign in as a <strong>Customer</strong> to book rentals and track orders.
          </span>
          <Link to="/auth?role=customer" className="btn-primary small">
            Customer Login / Register
          </Link>
        </div>
      )}

      <div className="hero-banner">
        <h1 className="hero-title">Rent Decor & Event Gear in Jaipur</h1>
        <p className="hero-sub">
          Verified local vendors, photo-checked handovers, and refundable security deposit protection.
        </p>

        <div className="search-box">
          <div className="search-input-group">
            <Search size={18} color="#94a3b8" />
            <input
              type="search"
              aria-label="Search listings"
              placeholder="Search backdrops, lights, chairs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="search-input-group">
            <Calendar size={18} color="#94a3b8" />
            <input
              type="date"
              aria-label="Event start date"
              value={dates.startDate}
              onChange={(e) =>
                setDates({
                  startDate: e.target.value,
                  endDate: dates.endDate || e.target.value,
                })
              }
            />
            <input
              type="date"
              aria-label="Event end date"
              value={dates.endDate}
              min={dates.startDate}
              onChange={(e) => setDates({ ...dates, endDate: e.target.value })}
            />
          </div>
          <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
            <option value="distance">Nearest first</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="rating">Top rated</option>
          </select>
        </div>
      </div>

      <div style={{ marginBottom: '2rem' }}>
        <div className="section-head">
          <h2>Explore Categories</h2>
          {category && (
            <button type="button" onClick={() => setCategory('')} className="link-button strong">
              Show all
            </button>
          )}
        </div>
        <ErrorBanner error={categories.error} onRetry={categories.reload} />
        <div className="category-grid">
          {topLevel.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(category === cat.slug ? '' : cat.slug)}
              className={`category-card ${category === cat.slug ? 'active' : ''}`}
            >
              <span style={{ fontSize: '1.5rem' }}>{cat.icon || '🎉'}</span>
              <div>
                <p style={{ fontWeight: '600', fontSize: '0.875rem' }}>{cat.name}</p>
                <p style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {cat.listingCount} {cat.listingCount === 1 ? 'listing' : 'listings'}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="section-head">
          <h2>
            {hasDates ? 'Available for your dates' : 'Rentals near you'} ({listings.data.items.length})
          </h2>
          <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <MapPin size={14} /> Within 25 km of {home ? 'your saved address' : 'central Jaipur'}
          </span>
        </div>

        <ErrorBanner error={listings.error} onRetry={listings.reload} />
        {listings.loading ? (
          <Loading label="Loading the Jaipur catalogue..." />
        ) : listings.data.items.length === 0 ? (
          <Empty title="No decor found nearby">
            Try another search, widen your dates or clear the category filter.
          </Empty>
        ) : (
          <div className="listings-grid">
            {listings.data.items.map((item) => (
              <div key={item.id} className="product-card">
                <div>
                  <Link to={`/listings/${item.id}`} className="plain-link">
                    <div className="card-image-wrapper">
                      <img src={imageOf(item)} alt={item.title} loading="lazy" />
                      <div className="price-tag">
                        {item.type === 'service'
                          ? `From ${rupees(item.priceFrom)}`
                          : `${rupees(item.pricePerDay)} / day`}
                      </div>
                    </div>
                  </Link>

                  <div className="card-content">
                    <p className="card-category">{item.category}</p>
                    <Link to={`/listings/${item.id}`} className="plain-link">
                      <h3>{item.title}</h3>
                    </Link>
                    <p>{item.description}</p>
                    <div className="card-meta">
                      {item.type === 'rental' ? (
                        <span>
                          Deposit: <strong>{rupees(item.depositPerUnit)}</strong>
                        </span>
                      ) : (
                        <span>Service, quote on request</span>
                      )}
                      <span className="muted">
                        {item.rating > 0 && (
                          <>
                            <Star size={11} fill="#f59e0b" color="#f59e0b" /> {item.rating} ·{' '}
                          </>
                        )}
                        {item.distanceKm != null && `${item.distanceKm} km`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="card-footer">
                  {item.type === 'rental' ? (
                    <button
                      type="button"
                      onClick={() => handleAdd(item)}
                      className="btn-primary"
                      style={{ width: '100%' }}
                      disabled={user && user.role !== 'customer'}
                    >
                      {addedId === item.id ? (
                        <>
                          <Check size={15} /> Added!
                        </>
                      ) : (
                        <>
                          <ShoppingCart size={15} /> Add to Cart
                        </>
                      )}
                    </button>
                  ) : (
                    <Link to="/quotes" className="btn-dark" style={{ width: '100%', justifyContent: 'center' }}>
                      Request a quote
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
