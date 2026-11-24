import PDFDocument from 'pdfkit';

const inr = (paise) =>
  `Rs ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PLATFORM = {
  name: 'Utsav Rent (pilot)',
  address: 'Jaipur, Rajasthan, India',
  gstin: 'GSTIN to be issued',
};

function row(doc, label, value, { bold = false } = {}) {
  const y = doc.y;
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, 50, y, { width: 330 });
  doc.text(value, 380, y, { width: 165, align: 'right' });
  doc.moveDown(0.3);
}

export function invoiceNumber(booking) {
  return `INV-${booking.bookingNo.replace('UR-', '')}`;
}

export function renderInvoice(stream, { booking, customer, organisation, vendor }) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: invoiceNumber(booking) } });
  doc.pipe(stream);
  const a = booking.amounts;

  doc.font('Helvetica-Bold').fontSize(18).text('Tax Invoice', { align: 'right' });
  doc
    .fontSize(10)
    .font('Helvetica')
    .text(`Invoice no: ${invoiceNumber(booking)}`, { align: 'right' });
  doc.text(`Booking: ${booking.bookingNo}`, { align: 'right' });
  doc.text(`Date: ${new Date(booking.payment?.paidAt ?? booking.createdAt).toISOString().slice(0, 10)}`, {
    align: 'right',
  });
  doc.moveDown();

  doc.font('Helvetica-Bold').text('From');
  doc.font('Helvetica').text(PLATFORM.name).text(PLATFORM.address).text(PLATFORM.gstin);
  doc.moveDown(0.5);
  doc.font('Helvetica-Bold').text('Billed to');
  doc.font('Helvetica').text(organisation?.name ?? customer.name);
  if (organisation?.gstin) doc.text(`GSTIN: ${organisation.gstin}`);
  doc.text(
    organisation?.billingAddress ??
      [booking.eventAddress?.line1, booking.eventAddress?.city].filter(Boolean).join(', '),
  );
  doc.text(organisation?.billingEmail ?? customer.email);
  doc.moveDown(0.5);
  doc.font('Helvetica-Bold').text('Supplier of rented goods / services');
  doc.font('Helvetica').text(vendor.businessName);
  if (vendor.gstin) doc.text(`GSTIN: ${vendor.gstin}`);
  doc.moveDown();

  doc.font('Helvetica-Bold').text('Items');
  doc.moveDown(0.3);
  for (const item of booking.items) {
    row(doc, `${item.titleSnapshot} x ${item.qty} for ${item.days} day(s)`, inr(item.lineTotal));
  }
  doc.moveDown(0.5);
  row(doc, 'Rent / service value (billed on behalf of the vendor)', inr(a.rent));
  if (a.deliveryFee) row(doc, 'Delivery', inr(a.deliveryFee));
  if (a.setupFee) row(doc, 'Setup', inr(a.setupFee));
  if (a.protectionFee) row(doc, 'Damage protection', inr(a.protectionFee));
  row(doc, 'Convenience fee', inr(a.convenienceFee));
  row(doc, 'GST 18% on platform fees (CGST 9% + SGST 9%)', inr(a.gst));
  if (a.deposit) row(doc, 'Refundable security deposit (not taxable)', inr(a.deposit));
  if (a.discount) row(doc, `Coupon ${booking.couponCode ?? ''}`, `- ${inr(a.discount)}`);
  if (a.creditUsed) row(doc, 'Utsav credit', `- ${inr(a.creditUsed)}`);
  doc.moveDown(0.3);
  row(doc, 'Total', inr(a.total), { bold: true });
  row(doc, 'Paid', inr(booking.payment?.paidAmount ?? 0));
  doc.moveDown();
  doc
    .fontSize(8)
    .fillColor('#555')
    .text(
      "GST applies to the platform's own fees. The vendor's GST on rent, where registered, is charged by the vendor. " +
        'This is a system-generated invoice for a student project in Razorpay test mode.',
    );
  doc.end();
}
