# Utsav Rent

A marketplace where people in Jaipur rent festive and event decor and hire local event services from verified vendors. The platform holds payments and security deposits until the event is done, checks every handover with photos, and settles damage claims and disputes.

Built with MongoDB, Express, React and Node.js.

| | Link |
|---|---|
| Live app (Vercel) | https://mern-project-vert-eta.vercel.app |
| Live API (Render) | https://mern-project-1-yc1x.onrender.com/api/v1 |
| API docs (Swagger) | https://mern-project-1-yc1x.onrender.com/api-docs |
| Health check | https://mern-project-1-yc1x.onrender.com/health |
| Source code | https://github.com/bansal1806/MERN-Project |
| Slides | [docs/slides.pdf](docs/slides.pdf) |

The API runs on Render's free tier, which sleeps when idle, so the first request after a while can take up to a minute. Open the health check link first to wake it up.

## Team

| Member | Built |
|---|---|
| Mahim ([@MahimOG](https://github.com/MahimOG)) | Frontend and database |
| Shourya Bansal ([@bansal1806](https://github.com/bansal1806)) | Backend API, login and security, payments, scheduled jobs |

## What each role can do

| Role | Main features |
|---|---|
| Visitor | Search by item, venue, date, price, rating and distance; see results in a grid or on a map; view listings and vendors; apply to become a vendor |
| Customer | Book rentals for the dates they choose, use coupons and credit, pay with Razorpay and download GST invoices. They can also chat, confirm deliveries, report problems, answer damage claims, request and negotiate quotes, and write reviews |
| Vendor | Complete KYC, manage listings and blocked dates, and accept, reject or cancel bookings. They also upload delivery and return photos, claim for damage, send quotes and track earnings |
| Admin | Review vendor applications, KYC documents and listings, settle disputes using photos and messages, and release payouts. They also manage users, categories, coupons and platform settings, and view reports, payments and the audit log |

## Demo logins

Everyone logs in on the same page, `/auth`, with just an email and password, and the app opens the right dashboard. Every demo account uses the password **`utsav123`**. These accounts come from the seed data, which the [local demo](#quick-start-local-demo) loads for you.

| Role | Email | Notes |
|---|---|---|
| Admin | `admin@utsavrent.in` | Approvals, disputes, payouts, settings, coupons |
| Vendor | `royal@utsavrent.in` | Royal Decorators Jaipur, 9 listings |
| Vendor | `pinkcity@utsavrent.in` | PinkCity Lights & DJ, has a quote in negotiation |
| Vendor (pending) | `shreeram@utsavrent.in` | Waiting for admin approval |
| Customer | `priya@utsavrent.in` | Has delivered and disputed bookings |
| Customer | `rohit@utsavrent.in` | College fest organiser with GST details |
| Customer | `aarav@utsavrent.in` | Has a completed booking and a pending payout |

The seed data also includes the coupons `XMAS10` and `WELCOME200`, and a new vendor application from Saini Flower House.

## How accounts are created

| Role | How they get an account |
|---|---|
| Customer | Registers on `/auth` |
| Vendor | Applies on `/become-a-vendor`, which doesn't create an account. An admin reviews the application at `/admin/applications`, contacts the applicant, creates the account and personally sends the login details. The vendor then uploads KYC documents, and an admin checks them before the vendor can list anything. |
| Admin | Is created on the server with `npm run create-admin -- email@example.com "Full Name"`, and is given the login details directly |

Vendors and admins created this way get a random temporary password. It is shown once and stored only as a bcrypt hash. Until they choose their own password, the server blocks everything except checking, renewing or ending their session and changing the password. An admin can replace a vendor's lost temporary password until the vendor chooses their own. Applications can never change an existing account, so if the email or phone number is already in use, no account is created.

## Tech stack

| Layer | Choice |
|---|---|
| Database | MongoDB Atlas, Mongoose (2dsphere geo search, transactions) |
| API | Node.js 22, Express 4, Zod validation through a `validate()` middleware |
| Auth | Email + password (bcrypt, cost 12), JWT access (15 min) and refresh (7 days) tokens in httpOnly cookies |
| Security | Helmet, strict CORS, express-rate-limit, express-mongo-sanitize, ownership checks, audit log |
| Payments | Razorpay test mode: orders, signature check, idempotent webhook, refunds; simulated payouts |
| Files | Multer + Cloudinary; KYC stored privately with short-lived links |
| Real-time | Socket.IO, signed in with the login cookie or a 60-second ticket |
| Jobs | node-cron |
| Cache | Redis (Upstash) when `REDIS_URL` is set, in-memory otherwise |
| Email | Nodemailer when SMTP is set |
| Maps | Leaflet with OpenStreetMap tiles, and cached Nominatim address search |
| Invoices | PDFKit |
| API docs | Swagger UI, generated from the routes and Zod schemas |
| Testing | Jest, Supertest and mongodb-memory-server; Vitest and React Testing Library; Playwright with axe; k6 |
| Code quality | ESLint, Prettier and GitHub Actions |
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4 with shared design tokens, Recharts, and self-hosted Fraunces, Inter and Yatra One fonts |

## Advanced features

| # | Feature | Why Utsav Rent needs it | How it is built | How to see it |
|---|---|---|---|---|
| 1 | **Razorpay payments** | Holding the payment and deposit until delivery is the main trust promise | Checkout creates one Razorpay order per cart. `POST /payments/verify` checks the HMAC-SHA256 signature. `POST /payments/webhook` checks the webhook signature on the raw body and stores each event ID, so a repeated event never pays twice. Refunds go through the Refunds API on cancellation, rejection, deposit return and dispute decisions. Every money movement is recorded in `payments`. | Pay with a test card, and the booking moves to `pending_vendor`. A tampered signature returns 400. The webhook log is at `GET /admin/webhooks`. |
| 2 | **Socket.IO real-time** | Vendors must answer within 6 hours, customers follow their order timeline, and quotes are negotiated in chat | Socket.IO runs on the same server and signs in with the access-token cookie or a 60-second ticket from `GET /auth/socket-ticket`, and it only accepts connections from the app's own origins. Rooms are `user:<id>`, `thread:<bookingOrQuoteId>` and `admins`. Events: `booking:status`, `notification:new`, `quote:new`, `quote:updated`, `message:new`. | Open two browsers. When the vendor accepts, the customer's timeline updates without a refresh, and chat messages appear live. |
| 3 | **Multer + Cloudinary uploads** | Listing and handover photos are the evidence in damage disputes, and vendors upload KYC documents | Multer keeps files in memory (never on disk), allows up to 8 files of 5 MB, and checks the real file type from its first bytes. Files are streamed to Cloudinary. KYC files are private, and admins open them through 5-minute signed links. | Upload a photo and it appears. An 8 MB file or a renamed `.exe` is rejected with a clear message. |
| 4 | **Rate limiting** | Login and the API are targets for password guessing and spam | 5 failed logins per 15 minutes per IP; the API allows 100 requests per minute (`API_RATE_LIMIT`), counted per visitor IP behind the Vercel and Render proxies (`TRUST_PROXY_HOPS`). Over the limit, it returns 429 with `Retry-After`. | Six wrong passwords in a row give "Too many login attempts, try again in 15 minutes". |
| 5 | **node-cron jobs** | Bookings run on timers | Each job is safe to run twice and every run is logged. Timeouts come from env, so the demo can use 2 minutes. The jobs: expire unpaid checkouts, auto-cancel and refund unanswered requests, default the return condition to good after 24 h, auto-accept damage claims after 48 h, refund deposits and queue payouts, complete service bookings, send delivery and pickup reminders, expire quotes and featured listings. | Set `VENDOR_REPLY_TIMEOUT_MIN=2`: an unanswered booking cancels and refunds on screen. |

Stretch features:
- Swagger docs at `/api-docs`, generated from the routes and their Zod schemas.
- Jest tests at **93% line coverage**, Vitest component tests, and Playwright end-to-end tests in a real browser.
- A k6 load test for search and checkout at 5x peak (`server/load/search-and-checkout.k6.js`).
- GitHub Actions CI.
- Search with event venue, distance, price and rating filters, and a Leaflet/OpenStreetMap results map.
- Redis cache: catalogue responses carry an `X-Cache` HIT/MISS header and are cleared when a listing changes.
- Admin chart data: `GET /admin/reports/timeseries` and `GET /admin/reports/top-categories`.
- Email confirmations.

## Architecture

![Architecture diagram](docs/architecture.png)

```mermaid
flowchart LR
  subgraph Browser
    SPA[React SPA on Vercel]
  end
  subgraph Render
    API[Express REST API /api/v1]
    WS[Socket.IO]
    CRON[node-cron jobs]
  end
  DB[(MongoDB Atlas)]
  RZP[Razorpay test mode]
  CLD[Cloudinary]
  OSM[OpenStreetMap Nominatim]
  REDIS[(Upstash Redis)]
  MAIL[SMTP email]

  SPA -- HTTPS + httpOnly cookies --> API
  SPA <-- websocket --> WS
  SPA -- Checkout widget --> RZP
  API --> DB
  CRON --> DB
  API -- orders, refunds --> RZP
  RZP -- signed webhook --> API
  API -- uploads, signed KYC links --> CLD
  API -- geocoding --> OSM
  API -- cache --> REDIS
  API -- confirmations --> MAIL
```

## Database (main collections)

![ER diagram](docs/er-diagram.png)

```mermaid
erDiagram
  USERS ||--o| VENDORS : "runs"
  USERS ||--o| ORGANISATIONS : "owns"
  VENDORS ||--o{ LISTINGS : "lists"
  CATEGORIES ||--o{ LISTINGS : "groups"
  USERS ||--o{ BOOKINGS : "books"
  VENDORS ||--o{ BOOKINGS : "fulfils"
  BOOKINGS }o--o{ LISTINGS : "items[]"
  BOOKINGS ||--o{ PAYMENTS : "charges, refunds, payouts"
  BOOKINGS ||--o| DISPUTES : "may have"
  BOOKINGS ||--o| REVIEWS : "reviewed by"
  USERS ||--o{ REQUIREMENTS : "posts"
  REQUIREMENTS ||--o{ QUOTES : "receives"
  VENDORS ||--o{ QUOTES : "sends"
  QUOTES ||--o| BOOKINGS : "becomes"
  USERS ||--o{ NOTIFICATIONS : "receives"
  BOOKINGS ||--o{ MESSAGES : "chat thread"
```

Other collections: `vendorapplications` (becomes a user and vendor when an admin creates the account), `carts`, `availability_blocks`, `coupons`, `settings`, `audit_logs`, `webhook_events`, `refreshtokens`, `geo_cache`, `counters`.

Money is stored in paise (₹1 = 100). Bookings snapshot titles and prices, so later edits to a listing don't change past orders.

## Booking lifecycle

![Booking state machine](docs/booking-lifecycle.png)

```mermaid
stateDiagram-v2
  [*] --> awaiting_payment: checkout or quote accepted
  awaiting_payment --> pending_vendor: rental paid
  awaiting_payment --> confirmed: service advance paid
  awaiting_payment --> cancelled: not paid in 30 min
  pending_vendor --> confirmed: vendor accepts
  pending_vendor --> cancelled: vendor rejects or 6 h pass (refund)
  confirmed --> delivered: delivery photos
  confirmed --> cancelled: cancelled under policy (refund)
  confirmed --> disputed: no-show
  delivered --> in_use: customer confirms
  in_use --> returned: pickup photos
  returned --> completed: good return, deposit refunded
  returned --> disputed: customer disputes damage claim
  in_use --> completed: service done and balance paid
  disputed --> completed: admin splits deposit
  disputed --> cancelled: admin refunds in full
```

If a customer reports a problem in time, a `delivered` or `in_use` booking also moves to `disputed`.

## Project structure

```text
.
├── client/              React app
│   ├── e2e/             Playwright tests
│   ├── public/          Logo and images
│   └── src/
│       ├── components/  Shared components, UI kit and landing page art
│       ├── context/     Login, cart and pop-up state
│       ├── hooks/       Reusable React hooks
│       ├── pages/       One file per screen
│       ├── services/    API, payments and Socket.IO
│       ├── test/        Vitest tests
│       └── utils/       Dates, prices, quotes and other helpers
├── server/              Express API
│   ├── load/            k6 load test
│   ├── scripts/         Seed data, admin creation and the local demo server
│   ├── src/
│   │   ├── config/      Environment, database and business settings
│   │   ├── controllers/ Request handlers
│   │   ├── docs/        Swagger generator
│   │   ├── jobs/        Scheduled jobs
│   │   ├── middlewares/ Login, roles, validation, uploads, rate limits and errors
│   │   ├── models/      Mongoose schemas and indexes
│   │   ├── routes/      API routes
│   │   ├── services/    Business rules
│   │   ├── sockets/     Socket.IO events
│   │   ├── utils/       Shared helpers
│   │   └── validators/  Zod schemas
│   └── tests/           Jest tests
├── docs/                Slides and diagrams
└── render.yaml          Render deployment settings
```

## Run it locally

You need Node.js 22, the version used by CI and Render.

### Quick start: local demo

This needs no accounts, API keys or server `.env` file. It uses a temporary database filled with demo data, test payments and local file storage, so it never touches Atlas, Razorpay or Cloudinary. The first run downloads MongoDB. **All data is reset when the API stops.**

1. Start the API:

   ```bash
   cd server
   npm install
   E2E_API_PORT=5000 npm run e2e:server
   ```

   In PowerShell, replace the last line with:

   ```powershell
   $env:E2E_API_PORT = '5000'
   npm run e2e:server
   ```

2. Start the app in a second terminal:

   ```bash
   cd client
   cp .env.example .env
   npm install
   npm run dev
   ```

3. Open `http://localhost:5173` and use any [demo login](#demo-logins).

This API doesn't reload by itself. After changing server code, stop it with `Ctrl + C` and start it again.

### Use your own database

You need a MongoDB Atlas cluster. The free M0 tier works. Transactions need a replica set, which Atlas provides.

1. In `server/`, run `npm install` and `cp .env.example .env`. Then fill in `MONGODB_URI`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
2. To load the demo data, run `npm run seed`.

   > **Warning:** this first deletes the app's data from the database in `MONGODB_URI`. Only use it on a new or test database, never on one with data you want to keep.

3. Run `npm run dev` in `server/`, then set up and start the client as shown above. **Anything you do in the app changes the database in `MONGODB_URI`, so use a separate one for development.**

In both setups, the API runs on `http://localhost:5000`, the app on `http://localhost:5173`, and the API docs on `http://localhost:5000/api-docs`.

**Without Razorpay keys**, the API uses a built-in test gateway, and payments in the app complete automatically. **Without Cloudinary keys**, uploads are kept in memory and served by the API. Production refuses to start without Razorpay keys.

### Environment variables

Never commit `.env` files. Copy `.env.example` in each folder and fill in your own values.

| Server variable | Needed? | What it's for |
|---|---|---|
| `MONGODB_URI` | Yes | Database connection, including the database name |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Yes | Sign login tokens. Use different random values of at least 32 characters |
| `CLIENT_URL` | In production | Allowed app addresses, separated by commas |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | In production | Razorpay test payments, refunds and webhooks |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Recommended when live | Permanent file storage; otherwise, uploads are lost when the API restarts |
| `REDIS_URL` | Optional | Shared cache |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional | Email confirmations |
| `NODE_ENV`, `PORT`, `TRUST_PROXY_HOPS`, `API_RATE_LIMIT` | Optional | Server mode, port, proxies and rate limit |
| `PAYMENT_TIMEOUT_MIN`, `VENDOR_REPLY_TIMEOUT_MIN`, `PAYOUT_DELAY_MIN`, `CLAIM_RESPONSE_MIN`, `CONDITION_DEADLINE_MIN`, `JOBS_CRON` | Optional | Time limits and how often jobs run. Shorten them for a demo |

| Client variable | What it's for |
|---|---|
| `VITE_API_URL` | API address: `http://localhost:5000/api/v1` locally or `/api/v1` on Vercel |
| `VITE_SOCKET_URL` | Socket.IO address |
| `VITE_RAZORPAY_KEY_ID` | Public Razorpay test key. Never put the secret key here |

### Server scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start with nodemon |
| `npm start` | Start for production |
| `npm run seed` | **Delete the app's data** from the database in `.env`, then load the demo data |
| `npm run e2e:server` | Start the API with a temporary demo database, on port 5055 unless `E2E_API_PORT` is set |
| `npm run create-admin -- email "Full Name"` | Create an admin in the database set in `.env` and show their temporary password once |
| `npm test` | Run all Jest tests (uses a temporary in-memory MongoDB) |
| `npm run coverage` | Tests plus coverage report (fails under 60%) |
| `npm run lint` / `npm run format` | ESLint / Prettier |

### Client scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start Vite on http://localhost:5173 |
| `npm run build` | Production build into `dist/` |
| `npm test` | Run the Vitest and Testing Library tests |
| `npm run e2e` | Run the Playwright end-to-end tests (starts its own API and client) |
| `npm run lint` / `npm run format` | ESLint / Prettier |

## Testing

| Level | Tool | What it covers | Run it |
|---|---|---|---|
| API and integration | Jest, Supertest, mongodb-memory-server | **164 tests, 93% line coverage.** API routes: auth, roles, validation, money maths, state changes, requests sent at the same time, webhooks, sockets | `cd server && npm test` |
| Components | Vitest, React Testing Library | **104 tests.** Single login and customer registration, vendor application, one-time login details, required password change, saved booking dates, slow-connection checkout, quote rules, dispute evidence, refund and payout confirmations, vendor cancellations, blocked dates, paused listings, coupon edits, report deadlines, notifications, clearing saved details, cart and checkout summary, booking timeline and actions, listing editor, pop-ups and toasts, admin actions and menu counts, money and API helpers | `cd client && npm test` |
| End to end | Playwright (Chromium) | **34 tests.** Booking dates and the cart kept through login, quotes agreed after the last counter-offer, payout confirmation; vendor cancellation and refund, unblocking dates, admin pauses, coupon edits, saved-address search, minimum rental days, reporting a service problem and protecting the last admin; marking notifications as read and clearing saved details; search, cart and pay, vendor accept, delivery and return photos, damage claim, dispute with evidence, admin decision and review; vendor application, admin-created account, required password change, KYC review and approval, listing create, edit and approval; every admin page and the dashboard menus; the marketing page, search and login renewal; role checks; main pages checked at 320, 375, 768, 861 and 1280px for sideways scrolling and header layout, with axe accessibility checks at 375 and 1280px | `cd client && npx playwright install chromium && npm run e2e` |
| Load | k6 | Search and cart pricing ramping to 5x peak, with p95 targets of 1.5 s for search and 2 s for cart | `cd server && npm run e2e:server`, then `k6 run load/search-and-checkout.k6.js` |

Last load run (k6 v2.4, local machine, 250 virtual users at peak for 2 minutes): 11,738 requests, 0 failed, search p95 12 ms, cart pricing p95 31 ms. Render's free tier is slower, so treat these as the code's ceiling, not production numbers.

End-to-end and load tests use the same temporary setup as the local demo, so they never touch live data. If port 5173 is in use, set `E2E_CLIENT_PORT` to a free port. Set `E2E_API_RATE_LIMIT=100000` for load runs so the per-IP limit does not cap the test.

## Contributing

Work is done on feature branches and merged into `main` through pull requests. Each one should be reviewed by the other member and pass CI. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Deploying

1. **Atlas:** create an M0 cluster in Mumbai, allow access from anywhere (`0.0.0.0/0`), and copy the connection string.
2. **Render:** create a Blueprint from `render.yaml`, then fill in the env values it asks for. Keep `TRUST_PROXY_HOPS=2`, because requests pass through both Vercel and Render's proxy, and the rate limiter needs the visitor's real IP. Set `CLIENT_URL` to the Vercel URL (`https://mern-project-vert-eta.vercel.app`). To also allow Vercel preview deployments, list several origins separated by commas, for example `https://utsav-rent.vercel.app,https://utsav-rent-git-main-<team>.vercel.app`.
3. **Vercel:** import the repo, set **Root Directory** to `client` (framework: Vite), and set `VITE_API_URL` to `/api/v1`, `VITE_SOCKET_URL` to `https://mern-project-1-yc1x.onrender.com` and `VITE_RAZORPAY_KEY_ID` to the test key ID. `client/vercel.json` forwards `/api/*` to the Render API, so the login cookies belong to the Vercel domain and also work in Safari and in browsers that block third-party cookies. Every other route goes to `index.html`. Socket.IO connects straight to Render and signs in with a short-lived ticket from `GET /auth/socket-ticket`. There is no root `vercel.json`, because the API runs on Render, where Socket.IO and the cron jobs can stay running.
4. **Razorpay:** in Test Mode, add a webhook to `https://mern-project-1-yc1x.onrender.com/api/v1/payments/webhook` for `payment.captured`, `payment.failed` and `refund.processed`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.
5. **Demo data (new, empty databases only):** in `server/.env` on your computer, set `MONGODB_URI` to the exact value used on Render, then run `npm run seed` once. Include the database name after `.mongodb.net/` (`/utsav-rent`); without one, MongoDB uses `test`. Afterwards, switch `server/.env` back to your development database. **Never run the seed again once the site is in use, because it deletes the app's data.**
6. **More admins:** with `MONGODB_URI` in `server/.env` set to the live database, run `npm run create-admin` as shown in [How accounts are created](#how-accounts-are-created). Then switch it back.
7. **Updates:** wait until both Vercel and Render are running the new version before testing. If you need to roll back, roll back both.
8. **Before a demo:** open the [health check](https://mern-project-1-yc1x.onrender.com/health) about five minutes early to wake up Render's free tier.

## API overview

All endpoints are under `/api/v1` and return `{ success, data, meta? }` or `{ success: false, message, error: { code, message } }`. The full list is in Swagger at `/api-docs`.

| Area | Main endpoints |
|---|---|
| Auth | `POST /auth/register` (customers only), `/auth/login` (all roles), `/auth/refresh`, `/auth/logout`, `GET /auth/me`, `/auth/socket-ticket` |
| Users | `GET/PATCH/DELETE /users/me`, `PATCH /users/me/password` |
| Catalogue | `GET /categories`, `/listings` (search by text, category, price, rating, distance, dates), `/listings/:id`, `/listings/:id/availability`, `/geocode` |
| Cart and bookings | `GET/PUT /cart`, `POST /bookings/checkout`, `GET /bookings`, `/bookings/:id`, `/bookings/:id/invoice`, cancel, confirm-delivery, claim accept/dispute, pay-balance, `/disputes` and replies |
| Payments | `POST /payments/verify`, `/payments/webhook` |
| Vendor | `POST /vendors/applications` (public application form), `POST /vendors/apply` (KYC details, vendors only), `/vendor/listings` CRUD, `/vendor/listings/:id/blocks` and `/blocks/remove`, `POST /bookings/:id/cancel`, `/vendor/bookings` accept/reject/deliver/return/condition, `/vendor/earnings` |
| Services | `/requirements`, `/requirements/:id/quotes`, `/quotes/:id/counter`, agree (vendor), accept (customer), reject (either side) |
| Community | `/reviews`, `/vendors/:id/reviews`, `/listings/:id/reviews`, `/organisations`, `/notifications` (read one or all), `/threads/:id/messages` |
| Uploads | `POST /uploads?purpose=...` (`listing`, `handover`, `dispute`, `avatar` or `kyc`), `/uploads/sign` |
| Admin | vendor applications and accounts, vendors and KYC, listings and featured, bookings and ops checks, disputes, payouts, payments, webhooks, categories, settings, coupons, users, reports, audit log |

## Business rules implemented

- **Fees:** 12% commission on rentals (8% for repeat customers), 8% on services, a 2% convenience fee (₹29–₹199), 5% damage protection (minimum ₹99, covers up to ₹5,000), a 10% delivery and setup margin, GST at 18% on platform fees, and a 2% gateway fee deducted from the vendor's share. Admins can change all of these at `/admin/settings`.
- **Deposits** are capped at the rent, with a ₹200 minimum, and refunded after a good return.
- **Cancellation:** 7+ days before the start, a full refund minus the convenience fee; 2–7 days, 75% back; under 48 hours, 25% back. The deposit is always refunded. A vendor who cancels gives the customer a ₹200 credit and gets a strike; 3 strikes in 90 days suspend the vendor. A vendor who has already been paid for part of the booking cannot cancel it themselves. Cancelling removes any unpaid payout for the booking, and refunds are sent only after the cancellation is saved.
- **Damage:** the vendor reports within 24 hours of pickup, otherwise the return counts as good. The claim comes from the listing's damage chart and is capped at the deposit plus protection. The customer accepts or disputes within 48 hours; no reply counts as accepted. Protection pays the claim before the deposit is touched.
- **Problems** must be reported within 2 hours of delivery for rentals, or within 48 hours of the customer confirming a service. The API sends the exact deadline as `reportBy`. No-shows can be reported after the start date, and admins can refund in full.
- **Services:** the customer pays a 30% advance (or the full amount). 30% of the vendor's share is released at confirmation, and the balance after completion.
- **Quotes:** up to 3 counter-offers in total. On their turn, the vendor can agree to the customer's price. This doesn't count as a counter-offer, and the customer then accepts and pays, or declines. Either side can decline while the quote is open.
- **Quality:** a rating below 3.5 after 10 reviews flags the vendor; below 3.0 pauses their listings. Vendors can undo their own pauses, but only an admin can undo a pause made by an admin or caused by low ratings. A new vendor's first 5 bookings get an operations check.
- **Saved details:** customers can remove their phone number, photo and billing details. Vendors can remove their logo, but must keep a phone number and at least one payout method.
- **Admins:** the last admin who can log in cannot delete their account.
- **Contact masking:** phone numbers and addresses stay hidden, and phone numbers and emails in chat are masked, until a booking is confirmed.
- **Repeat bookings** earn the customer a 5% credit, which can be spent at checkout.
