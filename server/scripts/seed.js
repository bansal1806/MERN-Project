import mongoose from 'mongoose';
import { env, isProd } from '../src/config/env.js';
import { connectDB } from '../src/config/db.js';
import {
  AvailabilityBlock,
  Booking,
  Cart,
  Category,
  Counter,
  Dispute,
  Listing,
  AuditLog,
  Coupon,
  Message,
  Notification,
  Organisation,
  Payment,
  Quote,
  RefreshToken,
  Requirement,
  Review,
  Setting,
  User,
  Vendor,
  VendorApplication,
  WebhookEvent,
} from '../src/models/index.js';
import { priceBooking } from '../src/services/pricing.js';
import { queuePayout } from '../src/services/payment.js';
import { toDay, addDays } from '../src/utils/dates.js';
import { hashPassword } from '../src/utils/password.js';

if (isProd) {
  console.error('Refusing to seed a production database');
  process.exit(1);
}

const DEMO_PASSWORD = 'utsav123';
const MALVIYA_NAGAR = [75.8243, 26.8549];
const point = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });
const kmFromMalviyaNagar = (km) => point(MALVIYA_NAGAR[0], MALVIYA_NAGAR[1] + km / 111.2);
const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=600&q=80`;
const rupees = (amount) => amount * 100;

const CATEGORIES = [
  { name: 'Backdrops & Mandaps', slug: 'backdrops-mandaps', icon: '🌸', sortOrder: 1 },
  { name: 'Lighting & Sound', slug: 'lighting-sound', icon: '💡', sortOrder: 2 },
  { name: 'Tents & Seating', slug: 'tents-seating', icon: '⛺', sortOrder: 3 },
  { name: 'Catering Equipment', slug: 'catering-equipment', icon: '🍲', sortOrder: 4 },
];

const LISTINGS = [
  {
    vendor: 'royal',
    category: 'backdrops-mandaps',
    title: 'Traditional Marigold & Rose Backdrop Set',
    description: 'Grand marigold and rose floral backdrop ideal for Mehendi & Sangeet functions.',
    tags: ['mehendi', 'sangeet', 'floral', 'diwali'],
    image: 'photo-1519741497674-611481863552',
    price: 2500,
    deposit: 1500,
    km: 3.2,
    quantity: 3,
    setupFee: 500,
    rating: 4.8,
  },
  {
    vendor: 'royal',
    category: 'backdrops-mandaps',
    title: 'Royal Carved Wooden Wedding Mandap',
    description: 'Four-pillar traditional mandap setup with silk drapes and brass hanging bells.',
    tags: ['wedding', 'mandap', 'pheras'],
    image: 'photo-1511795409834-ef04bbd61622',
    price: 8500,
    deposit: 5000,
    km: 4.5,
    quantity: 1,
    setupFee: 1500,
    rating: 4.9,
  },
  {
    vendor: 'royal',
    category: 'backdrops-mandaps',
    title: 'Pastel Drape & Fairy Light Photo Booth',
    description: '10x8 ft pastel chiffon backdrop with warm LED curtain lights for guest photos.',
    tags: ['photo booth', 'birthday', 'pastel'],
    image: 'photo-1520854221256-17451cc331bf',
    price: 1900,
    deposit: 1000,
    km: 2.8,
    quantity: 4,
    setupFee: 300,
    rating: 4.6,
  },
  {
    vendor: 'pinkcity',
    category: 'lighting-sound',
    title: '40 PAR LED RGB Stage Lights Package',
    description: 'High intensity PAR lights with DMX controller and cables for stage setup.',
    tags: ['par', 'stage', 'lights', 'fest'],
    image: 'photo-1516450360452-9312f5e86fc7',
    price: 4500,
    deposit: 3000,
    km: 5.1,
    quantity: 2,
    setupFee: 800,
    rating: 4.6,
    bulkPricing: [{ minQty: 2, pricePerDay: rupees(4000) }],
  },
  {
    vendor: 'pinkcity',
    category: 'lighting-sound',
    title: 'JBL Dual Top & Bass DJ Sound System',
    description: 'Complete 4000W sound rig with wireless microphones and mixer for sangeet nights.',
    tags: ['dj', 'sound', 'sangeet', 'speakers'],
    image: 'photo-1470225620780-dba8ba36b745',
    price: 6000,
    deposit: 4000,
    km: 6.0,
    quantity: 2,
    setupFee: 700,
    rating: 4.7,
  },
  {
    vendor: 'pinkcity',
    category: 'lighting-sound',
    title: 'Warm String Fairy Lights Bundle (500m)',
    description: 'Weatherproof warm-white LED string lights for lawn trees, roofs, and entrances.',
    tags: ['fairy lights', 'diwali', 'christmas', 'decor'],
    image: 'photo-1513885535751-8b9238bd345a',
    price: 1500,
    deposit: 800,
    km: 3.7,
    quantity: 6,
    setupFee: 400,
    rating: 4.5,
  },
  {
    vendor: 'royal',
    category: 'tents-seating',
    title: 'Royal Velvet Maharaja Chairs (Pair)',
    description: 'Handcrafted wooden frame with red velvet cushion for bride and groom seating.',
    tags: ['wedding', 'chairs', 'seating'],
    image: 'photo-1586023492125-27b2c045efd7',
    price: 1800,
    deposit: 1000,
    km: 3.2,
    quantity: 5,
    rating: 4.9,
  },
  {
    vendor: 'royal',
    category: 'tents-seating',
    title: 'Waterproof German Hanger Canopy (30x40 ft)',
    description: 'All-weather white event tent with side curtains and ceiling lining.',
    tags: ['tent', 'canopy', 'outdoor'],
    image: 'photo-1464366400600-7168b8af9bc3',
    price: 9500,
    deposit: 5000,
    km: 7.4,
    quantity: 2,
    setupFee: 2000,
    rating: 4.7,
  },
  {
    vendor: 'royal',
    category: 'tents-seating',
    title: 'Banquet Chairs with Gold Covers (Set of 50)',
    description: 'Cushioned banquet seating with clean white covers and gold satin bows.',
    tags: ['chairs', 'banquet', 'seating'],
    image: 'photo-1505236858219-8359eb29e329',
    price: 2500,
    deposit: 1500,
    km: 4.1,
    quantity: 6,
    rating: 4.6,
  },
  {
    vendor: 'royal',
    category: 'catering-equipment',
    title: 'Copper Chafing Dish Buffet Set (6 Units)',
    description: 'Hammered copper buffet warmers with fuel holders and serving ladles.',
    tags: ['buffet', 'catering', 'copper'],
    image: 'photo-1555244162-803834f70033',
    price: 2200,
    deposit: 1200,
    km: 4.0,
    quantity: 4,
    rating: 4.5,
  },
  {
    vendor: 'royal',
    category: 'catering-equipment',
    title: 'Live Chaat & Tandoor Counter Setup',
    description: 'Decorative wooden food stall counter with clay tandoor and serving trays.',
    tags: ['chaat', 'tandoor', 'food stall'],
    image: 'photo-1555939594-58d7cb561ad1',
    price: 3200,
    deposit: 2000,
    km: 5.5,
    quantity: 2,
    setupFee: 600,
    rating: 4.8,
  },
  {
    vendor: 'royal',
    category: 'catering-equipment',
    title: 'Insulated Beverage Dispenser & Glassware (100 Pax)',
    description: 'Dual stainless steel juice/mocktail dispensers with 100 matching glasses.',
    tags: ['drinks', 'glassware', 'catering'],
    image: 'photo-1514362545857-3bc16c4c7d1b',
    price: 1600,
    deposit: 1000,
    km: 3.9,
    quantity: 3,
    rating: 4.4,
  },
];

async function seed() {
  await connectDB();
  await Promise.all(
    [
      AuditLog,
      AvailabilityBlock,
      Booking,
      Cart,
      Category,
      Coupon,
      Counter,
      Dispute,
      Listing,
      Message,
      Notification,
      Organisation,
      Payment,
      Quote,
      RefreshToken,
      Requirement,
      Review,
      Setting,
      User,
      Vendor,
      VendorApplication,
      WebhookEvent,
    ].map((m) => m.deleteMany({})),
  );

  const categories = await Category.insertMany(CATEGORIES);
  const categoryId = Object.fromEntries(categories.map((c) => [c.slug, c._id]));

  const now = new Date();
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const [admin, ramesh, vikram, suresh, priya, rohit, aarav] = await User.insertMany([
    {
      name: 'Ops Admin',
      phone: '+919000000001',
      email: 'admin@utsavrent.in',
      passwordHash,
      role: 'admin',
      consentAt: now,
    },
    {
      name: 'Ramesh Kumar',
      phone: '+919000000002',
      email: 'royal@utsavrent.in',
      passwordHash,
      role: 'vendor',
      consentAt: now,
    },
    {
      name: 'Vikram Singh',
      phone: '+919000000005',
      email: 'pinkcity@utsavrent.in',
      passwordHash,
      role: 'vendor',
      consentAt: now,
    },
    {
      name: 'Suresh Meena',
      phone: '+919000000006',
      email: 'shreeram@utsavrent.in',
      passwordHash,
      role: 'vendor',
      consentAt: now,
    },
    {
      name: 'Priya Sharma',
      phone: '+919000000003',
      email: 'priya@utsavrent.in',
      passwordHash,
      consentAt: now,
      addresses: [
        {
          label: 'Home',
          line1: '12 Malviya Nagar',
          city: 'Jaipur',
          pincode: '302017',
          location: point(...MALVIYA_NAGAR),
        },
      ],
    },
    {
      name: 'Rohit Verma',
      phone: '+919000000004',
      email: 'rohit@utsavrent.in',
      passwordHash,
      consentAt: now,
      addresses: [
        {
          label: 'College',
          line1: 'JKLU Campus, Mahapura',
          city: 'Jaipur',
          pincode: '302026',
          location: point(75.6497, 26.8361),
        },
      ],
    },
    {
      name: 'Aarav Sharma',
      phone: '+919000000007',
      email: 'aarav@utsavrent.in',
      passwordHash,
      consentAt: now,
      addresses: [
        {
          label: 'Home',
          line1: '45 Vaishali Nagar',
          city: 'Jaipur',
          pincode: '302021',
          location: point(75.7266, 26.9115),
        },
      ],
    },
  ]);

  const kyc = (verified) => [
    { kind: 'aadhaar', fileKey: 'kyc/demo-aadhaar.pdf', verified },
    { kind: 'pan', fileKey: 'kyc/demo-pan.pdf', verified },
    { kind: 'shop_photo', fileKey: 'kyc/demo-shop.jpg', verified },
  ];

  const [royal, pinkcity] = await Vendor.insertMany([
    {
      userId: ramesh._id,
      businessName: 'Royal Decorators Jaipur',
      vendorType: ['decor', 'tent', 'catering'],
      description: 'Wedding and festive decor, seating and catering equipment since 2009.',
      address: 'Raja Park, Jaipur',
      location: point(75.827, 26.896),
      serviceRadiusKm: 20,
      status: 'approved',
      payout: { upiId: 'royaldecor@upi' },
      kycDocs: kyc(true),
      ratingAvg: 4.7,
      ratingCount: 38,
    },
    {
      userId: vikram._id,
      businessName: 'PinkCity Lights & DJ',
      vendorType: ['sound_light'],
      description: 'Stage lighting, DJ sound and fairy lights for sangeet nights and college fests.',
      address: 'Malviya Nagar, Jaipur',
      location: point(...MALVIYA_NAGAR),
      serviceRadiusKm: 25,
      status: 'approved',
      payout: { upiId: 'pinkcitylights@upi' },
      kycDocs: kyc(true),
      ratingAvg: 4.6,
      ratingCount: 22,
    },
    {
      userId: suresh._id,
      businessName: 'Shree Ram Tent House',
      vendorType: ['tent'],
      description: 'Tents, shamianas and seating for weddings and family functions.',
      address: 'Vaishali Nagar, Jaipur',
      location: point(75.7266, 26.9115),
      serviceRadiusKm: 15,
      status: 'pending',
      kycDocs: kyc(false),
    },
  ]);
  const vendorFor = { royal, pinkcity };

  const listings = await Listing.insertMany(
    LISTINGS.map((l) => ({
      vendorId: vendorFor[l.vendor]._id,
      type: 'rental',
      status: 'active',
      approvedAt: now,
      categoryId: categoryId[l.category],
      title: l.title,
      description: l.description,
      tags: l.tags,
      images: [{ url: img(l.image) }],
      quantity: l.quantity,
      pricePerDay: rupees(l.price),
      depositPerUnit: rupees(l.deposit),
      bulkPricing: l.bulkPricing ?? [],
      delivery: { available: true, baseFee: rupees(350) },
      setup: l.setupFee ? { available: true, fee: rupees(l.setupFee) } : { available: false },
      damageChart: { minor: rupees(l.deposit) / 4, major: rupees(l.deposit) / 2, totalLoss: rupees(l.deposit) },
      location: kmFromMalviyaNagar(l.km),
      ratingAvg: l.rating,
      ratingCount: 10 + Math.round(l.rating * 3),
      isFeatured: true,
    })),
  );
  const byTitle = (prefix) => listings.find((l) => l.title.startsWith(prefix));

  const year = now.getUTCFullYear();
  let seq = 122;
  const nextNo = () => `UR-${year}-${String(++seq).padStart(6, '0')}`;

  const makeBooking = ({ customer, vendor, lines, start, end, status, history, extra = {} }) => {
    const priced = priceBooking({
      lines,
      startDate: start,
      endDate: end,
      fulfilment: { delivery: true, setup: true },
      protection: true,
      commissionRate: vendor.commissionRate,
    });
    const address = customer.addresses[0];
    return {
      bookingNo: nextNo(),
      customerId: customer._id,
      vendorId: vendor._id,
      items: priced.items,
      startDate: toDay(start),
      endDate: toDay(end),
      eventAddress: { label: address.label, line1: address.line1, city: address.city, pincode: address.pincode },
      eventLocation: address.location,
      fulfilment: priced.fulfilment,
      protection: priced.protection,
      amounts: priced.amounts,
      status,
      statusHistory: ['awaiting_payment', ...history].map((s) => ({ status: s, at: now, by: customer._id })),
      payment: {
        orderId: `order_seed_${seq}`,
        paymentId: `pay_seed_${seq}`,
        paidAt: now,
        paidAmount: priced.amounts.total,
      },
      ...extra,
    };
  };

  const photos = [byTitle('Traditional'), byTitle('Royal Velvet'), byTitle('Banquet')].map((l) => l.images[0].url);
  const thisMonth = (day) => new Date(Date.UTC(year, now.getUTCMonth(), day));

  const bookings = await Booking.insertMany([
    makeBooking({
      customer: priya,
      vendor: royal,
      lines: [{ listing: byTitle('Traditional'), qty: 1 }],
      start: `${year}-12-24`,
      end: `${year}-12-26`,
      status: 'delivered',
      history: ['pending_vendor', 'confirmed', 'delivered'],
      extra: { handover: { deliveryPhotos: photos, deliveredAt: now } },
    }),
    makeBooking({
      customer: rohit,
      vendor: pinkcity,
      lines: [{ listing: byTitle('40 PAR'), qty: 2 }],
      start: addDays(now, 10),
      end: addDays(now, 11),
      status: 'pending_vendor',
      history: ['pending_vendor'],
    }),
    makeBooking({
      customer: priya,
      vendor: royal,
      lines: [{ listing: byTitle('Royal Velvet'), qty: 1 }],
      start: addDays(now, -5),
      end: addDays(now, -3),
      status: 'disputed',
      history: ['pending_vendor', 'confirmed', 'delivered', 'in_use', 'returned', 'disputed'],
      extra: {
        handover: {
          deliveryPhotos: photos,
          deliveredAt: addDays(now, -5),
          returnPhotos: photos,
          returnedAt: addDays(now, -2),
          condition: 'damaged',
        },
      },
    }),
    makeBooking({
      customer: aarav,
      vendor: royal,
      lines: [
        { listing: byTitle('Banquet'), qty: 2 },
        { listing: byTitle('Copper'), qty: 1 },
      ],
      start: thisMonth(1),
      end: thisMonth(2),
      status: 'completed',
      history: ['pending_vendor', 'confirmed', 'delivered', 'in_use', 'returned', 'completed'],
      extra: {
        handover: { deliveryPhotos: photos, returnPhotos: photos, condition: 'good' },
        depositRefund: { refundedAt: now },
      },
    }),
    makeBooking({
      customer: aarav,
      vendor: royal,
      lines: [{ listing: byTitle('Royal Carved'), qty: 1 }],
      start: addDays(now, 7),
      end: addDays(now, 8),
      status: 'confirmed',
      history: ['pending_vendor', 'confirmed'],
    }),
  ]);
  await Counter.create({ _id: `booking-${year}`, seq });

  await Payment.insertMany(
    bookings.map((b) => ({
      kind: 'charge',
      bookingId: b._id,
      bookingIds: [b._id],
      userId: b.customerId,
      vendorId: b.vendorId,
      amount: b.amounts.total,
      razorpayId: b.payment.orderId,
      razorpayOrderId: b.payment.orderId,
      razorpayPaymentId: b.payment.paymentId,
      status: 'success',
      note: 'Seed data',
    })),
  );
  const completed = bookings.find((b) => b.status === 'completed');
  completed.depositRefund.amount = completed.amounts.deposit;
  await completed.save();
  await Payment.create({
    kind: 'deposit_refund',
    bookingId: completed._id,
    userId: completed.customerId,
    vendorId: completed.vendorId,
    amount: completed.amounts.deposit,
    razorpayId: `rfnd_seed_${completed.bookingNo}`,
    status: 'success',
    note: 'Seed data',
  });
  await queuePayout(completed);

  const disputed = bookings.find((b) => b.status === 'disputed');
  disputed.damageClaim = {
    amount: rupees(800),
    photos,
    note: 'Minor floral frame damage on one chair',
    status: 'disputed',
    raisedAt: addDays(now, -2),
    respondBy: now,
    respondedAt: addDays(now, -1),
  };
  await disputed.save();
  await Dispute.create({
    bookingId: disputed._id,
    raisedBy: ramesh._id,
    raisedByRole: 'vendor',
    reason: 'damage',
    claimAmount: rupees(800),
    evidence: photos,
    responses: [{ by: ramesh._id, role: 'vendor', message: 'Minor floral frame damage on one chair', files: [] }],
  });

  await Review.create({
    bookingId: completed._id,
    customerId: completed.customerId,
    vendorId: completed.vendorId,
    listingIds: completed.items.map((i) => i.listingId),
    rating: 5,
    text: 'Chairs were spotless and delivered on time.',
  });

  await Coupon.create([
    {
      code: 'XMAS10',
      description: '10% off up to Rs 500 this Christmas',
      type: 'percent',
      value: 10,
      maxDiscount: rupees(500),
      usageLimit: 100,
    },
    {
      code: 'WELCOME200',
      description: 'Rs 200 off your first rental',
      type: 'flat',
      value: rupees(200),
      minOrder: rupees(1000),
    },
  ]);

  const organisation = await Organisation.create({
    ownerId: rohit._id,
    name: 'JKLU Fest Committee',
    type: 'college',
    gstin: '08ABCDE1234F1Z5',
    billingAddress: 'JK Lakshmipat University, Mahapura, Jaipur',
    billingEmail: 'fest@jklu.edu.in',
  });
  rohit.organisationId = organisation._id;
  await rohit.save();

  const requirement = await Requirement.create({
    postedBy: rohit._id,
    organisationId: organisation._id,
    eventType: 'College fest stage and sound',
    eventDate: toDay(addDays(now, 21)),
    endDate: toDay(addDays(now, 22)),
    guests: 800,
    budgetMin: rupees(40000),
    budgetMax: rupees(80000),
    details: '40 PAR lights, a 4000W sound system and a stage backdrop for two days.',
    address: 'JKLU Campus, Mahapura',
    location: point(75.6497, 26.8361),
    expiresAt: addDays(now, 14),
  });
  await Quote.create({
    requirementId: requirement._id,
    vendorId: pinkcity._id,
    rounds: [
      { by: 'vendor', amount: rupees(72000), message: 'Lights, sound, operator and setup for both days' },
      { by: 'customer', amount: rupees(60000), message: 'Student budget, can you do 60k?' },
      { by: 'vendor', amount: rupees(65000), message: '65k is our best price with the operator' },
    ],
    status: 'countered',
  });

  await VendorApplication.create({
    name: 'Meera Saini',
    businessName: 'Saini Flower House',
    email: 'meera@example.com',
    phone: '+919000000008',
    vendorType: ['decor', 'decorator'],
    address: 'Chandpole Bazaar, Jaipur',
    description: 'Fresh flower decoration for weddings and pujas.',
    consentAt: now,
  });

  console.log(`\nSeed complete. Password for every account: ${DEMO_PASSWORD}`);
  const accounts = [
    ['Admin', admin, 'Ops team'],
    ['Vendor', ramesh, 'Royal Decorators Jaipur'],
    ['Vendor', vikram, 'PinkCity Lights & DJ'],
    ['Vendor', suresh, 'Shree Ram Tent House, waiting for approval'],
    ['Customer', priya, 'Priya'],
    ['Customer', rohit, 'Rohit'],
    ['Customer', aarav, 'Aarav'],
  ];
  for (const [role, user, note] of accounts) {
    console.log(`  ${role.padEnd(9)} ${user.email.padEnd(24)} ${user.phone}  (${note})`);
  }
  console.log(
    `${categories.length} categories, ${listings.length} listings, ${bookings.length} bookings in ${mongoose.connection.name} (${env.NODE_ENV})`,
  );
  console.log('Coupons: XMAS10, WELCOME200. Rohit has an organisation and an open quote negotiation with PinkCity.');
}

try {
  await seed();
} catch (err) {
  console.error('Seed failed:', err);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
