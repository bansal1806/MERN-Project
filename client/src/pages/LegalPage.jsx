import SiteFooter from '../components/SiteFooter';

const TERMS = {
  title: 'Terms of use',
  intro:
    'Utsav Rent is a student project. Payments run in test mode, so no real money changes hands. These terms explain how the project works. They are not legal advice.',
  sections: [
    {
      heading: 'What Utsav Rent does',
      points: [
        'Customers can rent event items and ask vendors for quotes.',
        'Vendors own the items and provide the services. Utsav Rent does not own any stock.',
        'Vendors apply through a form. Admins review each application, and create an account for the vendor if it is accepted.',
        'Admins check vendors and listings, settle disputes and release vendor payouts.',
      ],
    },
    {
      heading: 'Booking and paying',
      points: [
        'You see the full price, including fees and the deposit, before you pay.',
        'Unpaid bookings expire after 30 minutes. If a vendor does not answer a paid rental request within 6 hours, it is cancelled and refunded.',
        'For a service quote, you can pay a 30% advance or the full amount.',
        'Admins can change fees and limits for future bookings. The price shown when you pay is the one that applies.',
      ],
    },
    {
      heading: 'Cancelling',
      points: [
        'Before the vendor accepts a rental: a full refund.',
        '7 or more days before the start: a full refund, minus the convenience fee.',
        'From 2 to 7 days before: 75% of what you paid, not counting the deposit.',
        'Less than 48 hours before: 25% of what you paid, not counting the deposit.',
        'Your deposit is always refunded in full if you cancel.',
        'If a vendor cancels a confirmed booking, you get a full refund and ₹200 credit, and the vendor gets a strike. 3 strikes in 90 days suspend their account.',
      ],
    },
    {
      heading: 'Handovers, deposits and damage',
      points: [
        'For rentals, vendors add at least 3 photos at delivery and 3 at return.',
        'For rentals, report missing items or quality problems within 2 hours of delivery. For services, you have 48 hours after you confirm the service.',
        'After a good return, your deposit is refunded once the 48-hour window ends.',
        'Vendors have 24 hours after pickup to report damage. You have 48 hours to accept or dispute a claim. If you do not answer, it is accepted.',
        'If you dispute a claim, an admin compares the photos and decides how to split the deposit.',
      ],
    },
    {
      heading: 'Using the site fairly',
      points: [
        'Give accurate information, and only upload files you are allowed to share.',
        'Do not misuse other people’s details, the chat or the review system.',
        'Admins can block accounts and suspend vendors who break these rules.',
      ],
    },
  ],
};

const PRIVACY = {
  title: 'Privacy policy',
  intro:
    'This page explains what Utsav Rent stores and why. It is a student project, so please do not upload real identity documents. This page is not legal advice.',
  sections: [
    {
      heading: 'What we store',
      points: [
        'Account details: your name, email, a hashed version of your password and, if you add them, your phone number, photo and addresses.',
        'Activity: your bookings, quotes, messages, reviews, notifications and the photos you upload.',
        'Organisation details, if you add them for GST invoices.',
        'Vendor applications: your name, email, phone number, business details and address, plus notes added by admins.',
        'Vendor details: business information, location, payout details and identity documents.',
      ],
    },
    {
      heading: 'How we use it',
      points: [
        'We use this information to run bookings, payments, chat, refunds, disputes and vendor checks.',
        'We use vendor applications to review your business, contact you and set up your account. Only admins can see them.',
        'Customer and vendor contact details stay hidden from each other until a booking is confirmed.',
        'Vendor identity documents are private. Admins open them using links that expire after 5 minutes.',
        'Admin actions are recorded so they can be checked later.',
      ],
    },
    {
      heading: 'Services that help run the site',
      points: [
        'Vercel and Render host the site, and MongoDB Atlas stores its data.',
        'Cloudinary stores uploaded files.',
        'Razorpay handles test payments.',
        'OpenStreetMap handles address searches and provides the map.',
        'Some demo photos load from Unsplash.',
      ],
    },
    {
      heading: 'Cookies and browser storage',
      points: [
        'Two secure login cookies keep you signed in. One lasts 15 minutes and the other lasts up to 7 days.',
        'Your browser also remembers your cart and whether you have signed in before.',
        'We do not use advertising or analytics cookies.',
      ],
    },
    {
      heading: 'Your choices',
      points: [
        'You can update your details on your profile page.',
        'You can delete your account there once you have no active bookings. This removes your name, email, phone number, photo and addresses.',
        'Past bookings, including their event addresses, and payment records are kept. Messages, reviews and uploaded files may also remain.',
        'Deleting a vendor account removes its application and payout details and pauses its listings. Its business details and identity documents remain.',
        'Applications that do not lead to an account, including rejected ones, stay saved. They are not deleted automatically.',
        'For general questions, open an issue on the project’s GitHub page. Issues are public, so do not include personal information.',
      ],
    },
  ],
};

function LegalPage({ title, intro, sections }) {
  return (
    <div className="with-footer">
      <article className="legal-page">
        <h1>{title}</h1>
        <p className="legal-intro">{intro}</p>
        {sections.map(({ heading, points }) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <ul>
              {points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="muted">Last updated 1 December 2026</p>
      </article>
      <SiteFooter />
    </div>
  );
}

export function TermsPage() {
  return <LegalPage {...TERMS} />;
}

export function PrivacyPage() {
  return <LegalPage {...PRIVACY} />;
}
