import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Calendar, MapPin, ShoppingCart, Check, Star, SlidersHorizontal, Map, LayoutGrid } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useResource } from '../hooks/useResource';
import { api, apiList } from '../services/api';
import { imageOf, rupees, toPaise } from '../utils/format';
import { JAIPUR_CENTER } from '../utils/constants';
import { Empty, ErrorBanner, Loading } from '../components/Feedback';
import { ListingGridSkeleton } from '../components/ui/Skeleton';
import AddressSearch from '../components/AddressSearch';

const ResultsMap = lazy(() => import('../components/ResultsMap'));
const RADII = [5, 10, 25, 50];

export default function BrowsePage() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { addItem } = useCart();
  const [category, setCategory] = useState(() => params.get('category') ?? '');
  const [searchTerm, setSearchTerm] = useState(() => params.get('q') ?? '');
  const [query, setQuery] = useState(searchTerm);
  const [dates, setDates] = useState(() => {
    const date = params.get('date') ?? '';
    return { startDate: date, endDate: date };
  });
  const [requestedVenue] = useState(() => params.get('venue') ?? '');
  const [venueNote, setVenueNote] = useState('');
  const [sort, setSort] = useState('distance');
  const [addedId, setAddedId] = useState(null);
  const [venue, setVenue] = useState(null);
  const [radiusKm, setRadiusKm] = useState(25);
  const [type, setType] = useState('');
  const [priceInput, setPriceInput] = useState({ min: '', max: '' });
  const [price, setPrice] = useState({ min: '', max: '' });
  const [minRating, setMinRating] = useState('');
  const [view, setView] = useState('grid');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchTerm.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => setPrice(priceInput), 500);
    return () => clearTimeout(timer);
  }, [priceInput]);

  useEffect(() => {
    if (requestedVenue.length < 3) return undefined;
    let active = true;
    api
      .get('/geocode', { q: requestedVenue })
      .then(({ results }) => {
        if (!active) return;
        const [match] = results;
        if (match) setVenue({ lat: match.lat, lng: match.lng, label: match.label.split(',').slice(0, 2).join(',') });
        else setVenueNote(`We couldn’t find “${requestedVenue}”. Try a nearby area.`);
      })
      .catch(() => active && setVenueNote(`We couldn’t look up “${requestedVenue}”. Please search for it again.`));
    return () => {
      active = false;
    };
  }, [requestedVenue]);

  const home = user?.addresses?.find((a) => a.location)?.location?.coordinates;
  const lng = venue ? venue.lng : home ? home[0] : JAIPUR_CENTER.lng;
  const lat = venue ? venue.lat : home ? home[1] : JAIPUR_CENTER.lat;
  const placeLabel = venue ? venue.label : home ? 'your saved address' : 'central Jaipur';
  const activeFilters = [type, price.min, price.max, minRating].filter(Boolean).length;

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
          radiusKm,
          sort,
          limit: 48,
          type,
          minPrice: price.min ? toPaise(price.min) : undefined,
          maxPrice: price.max ? toPaise(price.max) : undefined,
          rating: minRating || undefined,
          startDate: hasDates ? dates.startDate : undefined,
          endDate: hasDates ? dates.endDate : undefined,
        },
      }),
    [
      query,
      category,
      lat,
      lng,
      radiusKm,
      sort,
      type,
      price.min,
      price.max,
      minRating,
      hasDates,
      dates.startDate,
      dates.endDate,
    ],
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
            <Search size={18} color="var(--color-ink-muted)" />
            <input
              type="search"
              aria-label="Search listings"
              placeholder="Search backdrops, lights, chairs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="search-input-group">
            <Calendar size={18} color="var(--color-ink-muted)" />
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
            <option value="newest">Newest</option>
          </select>
          <button
            type="button"
            className={`btn-outline filter-toggle ${showFilters ? 'active' : ''}`}
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
          >
            <SlidersHorizontal size={15} /> Filters{activeFilters ? ` (${activeFilters})` : ''}
          </button>
        </div>

        <div className="venue-row">
          {venueNote && !venue && (
            <p role="status" className="warn mb-2">
              {venueNote}
            </p>
          )}
          <AddressSearch
            placeholder="Event venue, e.g. Birla Auditorium or Malviya Nagar"
            onPick={(r) => setVenue({ lat: r.lat, lng: r.lng, label: r.label.split(',').slice(0, 2).join(',') })}
          />
          {venue && (
            <button type="button" className="link-button venue-clear" onClick={() => setVenue(null)}>
              Use {home ? 'my saved address' : 'central Jaipur'}
            </button>
          )}
        </div>

        {showFilters && (
          <div className="filter-panel">
            <label>
              Show
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Rentals and services</option>
                <option value="rental">Rentals only</option>
                <option value="service">Services only</option>
              </select>
            </label>
            <label>
              Distance
              <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}>
                {RADII.map((r) => (
                  <option key={r} value={r}>
                    Within {r} km
                  </option>
                ))}
              </select>
            </label>
            <label>
              Min price (₹/day)
              <input
                type="number"
                min={0}
                value={priceInput.min}
                onChange={(e) => setPriceInput({ ...priceInput, min: e.target.value })}
              />
            </label>
            <label>
              Max price (₹/day)
              <input
                type="number"
                min={0}
                value={priceInput.max}
                onChange={(e) => setPriceInput({ ...priceInput, max: e.target.value })}
              />
            </label>
            <label>
              Rating
              <select value={minRating} onChange={(e) => setMinRating(e.target.value)}>
                <option value="">Any rating</option>
                <option value="4.5">4.5★ and up</option>
                <option value="4">4★ and up</option>
                <option value="3">3★ and up</option>
              </select>
            </label>
            {activeFilters > 0 && (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setType('');
                  setPriceInput({ min: '', max: '' });
                  setMinRating('');
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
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
                <p style={{ fontSize: '0.75rem', color: 'var(--color-ink-muted)' }}>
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
          <span className="results-tools">
            <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <MapPin size={14} /> Within {radiusKm} km of {placeLabel}
            </span>
            <span className="segmented compact" role="tablist" aria-label="Results view">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'grid'}
                className={view === 'grid' ? 'active' : ''}
                onClick={() => setView('grid')}
              >
                <LayoutGrid size={14} /> Grid
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'map'}
                className={view === 'map' ? 'active' : ''}
                onClick={() => setView('map')}
              >
                <Map size={14} /> Map
              </button>
            </span>
          </span>
        </div>

        <ErrorBanner error={listings.error} onRetry={listings.reload} />
        {listings.loading ? (
          <ListingGridSkeleton label="Loading the Jaipur catalogue..." />
        ) : listings.data.items.length === 0 ? (
          <Empty title="No decor found nearby">
            Try another search, a bigger distance, other dates or fewer filters.
          </Empty>
        ) : view === 'map' ? (
          <Suspense fallback={<Loading label="Loading map..." />}>
            <ResultsMap center={{ lat, lng }} radiusKm={radiusKm} items={listings.data.items} />
          </Suspense>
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
                            <Star size={11} fill="var(--color-marigold-500)" color="var(--color-marigold-500)" />{' '}
                            {item.rating} ·{' '}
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
