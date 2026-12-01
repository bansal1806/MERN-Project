import { Booking, Organisation, User, Vendor } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { applyChanges } from '../utils/changes.js';
import { ok } from '../utils/respond.js';
import { bookingRole } from '../services/access.js';
import { invoiceNumber, renderInvoice } from '../services/invoice.js';
import { geocode as runGeocode } from '../services/geocode.js';
import { createReview, listReviews } from '../services/review.js';
import {
  acceptQuote,
  agreeToQuote,
  counterQuote,
  myRequirements,
  openRequirementsFor,
  postRequirement,
  rejectQuote,
  sendQuote,
} from '../services/quote.js';

export async function createRequirement(req, res) {
  ok(res, await postRequirement(req.user, req.body), { status: 201 });
}

export async function listOpenRequirements(req, res) {
  const { items, meta } = await openRequirementsFor(req.vendor, req.query);
  ok(res, items, { meta });
}

export async function listMyRequirements(req, res) {
  ok(res, await myRequirements(req.user));
}

export async function quote(req, res) {
  ok(res, await sendQuote(req.vendor, req.params.id, req.body), { status: 201 });
}

export async function counter(req, res) {
  ok(res, await counterQuote(req.user, req.params.id, req.body));
}

export async function accept(req, res) {
  ok(res, await acceptQuote(req.user, req.params.id, req.body), { status: 201 });
}

export async function agree(req, res) {
  ok(res, await agreeToQuote(req.user, req.params.id));
}

export async function reject(req, res) {
  ok(res, await rejectQuote(req.user, req.params.id));
}

export async function review(req, res) {
  ok(res, await createReview(req.user, req.body), { status: 201 });
}

export async function vendorReviews(req, res) {
  const { items, meta } = await listReviews({ vendorId: req.params.id }, req.query);
  ok(res, items, { meta });
}

export async function listingReviews(req, res) {
  const { items, meta } = await listReviews({ listingIds: req.params.id }, req.query);
  ok(res, items, { meta });
}

export async function createOrganisation(req, res) {
  if (req.user.organisationId)
    throw new AppError(409, 'ORGANISATION_EXISTS', 'You already have an organisation profile');
  const organisation = await Organisation.create({ ...req.body, ownerId: req.user._id });
  req.user.organisationId = organisation._id;
  await req.user.save();
  ok(res, organisation, { status: 201 });
}

async function myOrganisation(user) {
  const organisation =
    user.organisationId && (await Organisation.findOne({ _id: user.organisationId, ownerId: user._id }));
  if (!organisation) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'You have no organisation profile yet');
  return organisation;
}

export async function getOrganisation(req, res) {
  ok(res, await myOrganisation(req.user));
}

export async function updateOrganisation(req, res) {
  const organisation = await myOrganisation(req.user);
  applyChanges(organisation, req.body);
  await organisation.save();
  ok(res, organisation);
}

export async function invoice(req, res) {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (!(await bookingRole(req.user, booking))) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (!booking.payment?.paidAt) throw new AppError(409, 'NOT_PAID', 'An invoice is available once the booking is paid');

  const [customer, organisation, vendor] = await Promise.all([
    User.findById(booking.customerId).select('name email'),
    booking.organisationId ? Organisation.findById(booking.organisationId) : null,
    Vendor.findById(booking.vendorId).select('businessName gstin'),
  ]);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber(booking)}.pdf"`);
  renderInvoice(res, { booking, customer, organisation, vendor });
}

export async function geocode(req, res) {
  ok(res, await runGeocode(req.query.q));
}
