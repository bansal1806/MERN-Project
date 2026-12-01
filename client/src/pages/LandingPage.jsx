import { useRef, useState } from 'react';
import { Link, createSearchParams, useNavigate } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Camera, Scale, Search, WalletCards } from 'lucide-react';
import CategoryArt from '../components/landing/CategoryArt';
import CourtyardScene from '../components/landing/CourtyardScene';
import EveningScene from '../components/landing/EveningScene';
import SiteFooter from '../components/SiteFooter';
import { LAST_STEP, useSceneStep } from '../hooks/useSceneStep';
import { useSeen } from '../hooks/useSeen';
import { daysFromToday } from '../utils/format';

const VENDOR_SIGN_UP = '/become-a-vendor';

const SCENES = [
  'An empty courtyard',
  'The mandap goes up',
  'Marigolds are hung',
  'The lights come on',
  'Ready to celebrate',
];

const CATEGORIES = [
  { slug: 'backdrops-mandaps', name: 'Backdrops and mandaps', art: 'backdrop', tone: 'rose' },
  { slug: 'lighting-sound', name: 'Lighting and sound', art: 'lanterns', tone: 'night' },
  { slug: 'tents-seating', name: 'Tents and seating', art: 'tent', tone: 'leaf' },
  { slug: 'catering-equipment', name: 'Catering equipment', art: 'dishes', tone: 'clay' },
];

const STEPS = [
  { title: 'Find it', text: 'Search near your venue and see what is free on your date.' },
  { title: 'Book it', text: 'See every fee and your deposit before you pay.' },
  { title: 'Celebrate', text: 'Check the delivery photos, confirm everything is right and enjoy your event.' },
  { title: 'Return it', text: 'After a good return, your deposit is refunded once the 48-hour window ends.' },
];

const SAFEGUARDS = [
  {
    icon: BadgeCheck,
    title: 'Vendors are checked first',
    text: 'An admin checks each vendor’s documents before approving them.',
  },
  {
    icon: Camera,
    title: 'Photos at both handovers',
    text: 'For rentals, vendors add at least three photos at delivery and three at return.',
  },
  {
    icon: WalletCards,
    title: 'Your deposit stays in view',
    text: 'See your deposit before you pay, then check your booking for refunds or claims.',
  },
  {
    icon: Scale,
    title: 'Someone reviews disputes',
    text: 'If you disagree with a damage claim, an admin compares the photos and decides.',
  },
];

function HeroSearch() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ q: '', venue: '', date: '' });
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = (event) => {
    event.preventDefault();
    const filled = Object.entries(form)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value);
    navigate({ pathname: '/browse', search: createSearchParams(filled).toString() });
  };

  return (
    <form role="search" aria-label="Find items for your event" className="hero-search" onSubmit={submit}>
      <label className="hero-search-wide">
        What do you need?
        <input type="search" value={form.q} onChange={set('q')} placeholder="Mandap, lights, chairs" />
      </label>
      <label>
        Venue
        <input value={form.venue} onChange={set('venue')} placeholder="Malviya Nagar" maxLength={120} />
      </label>
      <label>
        Event date
        <input type="date" value={form.date} min={daysFromToday(0)} onChange={set('date')} />
      </label>
      <button type="submit" className="btn-primary hero-search-wide">
        <Search size={18} /> Search
      </button>
    </form>
  );
}

function Hero() {
  const trackRef = useRef(null);
  const step = useSceneStep(trackRef);

  return (
    <section className="landing-hero">
      <div className="hero-copy">
        <div className="hero-copy-inner">
          <h1>Your celebration, beautifully set.</h1>
          <p className="hero-lead">
            Rent decor, lights, seating and catering equipment from checked vendors in Jaipur.
          </p>
          <HeroSearch />
          <p className="hero-vendor">
            Have event items to rent out? <Link to={VENDOR_SIGN_UP}>Become a vendor</Link>
          </p>
        </div>
      </div>

      <div ref={trackRef} className="scene-track">
        <div className="scene-stage">
          <CourtyardScene step={step} />
          <div className={`scene-caption ${step === LAST_STEP ? 'done' : ''}`} aria-hidden="true">
            <p key={step}>{SCENES[step]}</p>
            <div className="scene-progress">
              {SCENES.slice(1).map((label, i) => (
                <span key={label} className={i < step ? 'on' : ''} />
              ))}
            </div>
            {step < LAST_STEP && <small>Scroll to decorate</small>}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const closingRef = useRef(null);
  const closingSeen = useSeen(closingRef);
  return (
    <div className="landing">
      <Hero />

      <section className="landing-section" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="reveal">
          Start with what you need
        </h2>
        <ul className="category-windows">
          {CATEGORIES.map(({ slug, name, art, tone }) => (
            <li key={slug} className="reveal">
              <Link to={`/browse?category=${slug}`} className={`category-window ${tone}`}>
                <span className="category-frame">
                  <CategoryArt name={art} />
                </span>
                <span className="category-name">
                  {name} <ArrowRight size={18} aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-section how" aria-labelledby="how-heading">
        <h2 id="how-heading" className="reveal">
          From search to safe return
        </h2>
        <ol className="how-steps">
          {STEPS.map(({ title, text }) => (
            <li key={title} className="reveal">
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="trust" aria-labelledby="trust-heading">
        <div className="trust-inner">
          <div className="reveal">
            <h2 id="trust-heading">Know what happens at every handover</h2>
            <p>
              Delivery and return photos stay with your booking, so you and the vendor can both check what was handed
              over.
            </p>
          </div>
          <ul className="trust-list">
            {SAFEGUARDS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="reveal">
                <Icon size={26} aria-hidden="true" />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-section vendors" aria-labelledby="vendors-heading">
        <div className="reveal">
          <h2 id="vendors-heading">Got decor sitting in storage?</h2>
          <p>
            List it for rent, then manage bookings, stock, quotes and earnings in one place. After an admin approves
            your shop and listing, customers can book it.
          </p>
          <Link to={VENDOR_SIGN_UP} className="btn-primary landing-cta">
            List your items <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <figure className="reveal">
          <img
            src="/vendor-calendar.webp"
            width="1200"
            height="525"
            loading="lazy"
            alt="Vendor calendar showing how many of an item are free each day"
          />
          <figcaption>The vendor calendar, shown with demo data</figcaption>
        </figure>
      </section>

      <section ref={closingRef} className={`closing ${closingSeen ? 'seen' : ''}`} aria-labelledby="closing-heading">
        <EveningScene />
        <h2 id="closing-heading">What are you celebrating?</h2>
        <p>Find decor for weddings, festivals, birthdays and more.</p>
        <Link to="/browse" className="btn-primary landing-cta">
          Browse decor <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>

      <SiteFooter />
    </div>
  );
}
