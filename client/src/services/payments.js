import { api } from './api';

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_SRC;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Razorpay. Check your internet connection.'));
    document.body.appendChild(script);
  });
}

export async function payOrder(order, { user, description }) {
  if (!order) return { paid: true, free: true };

  if (order.mode === 'fake') {
    const result = await api.post('/payments/dev/simulate', {
      orderId: order.id,
    });
    return { paid: true, result };
  }

  await loadCheckout();
  const key = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (!key) throw new Error('Razorpay key is not configured');

  return new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'Utsav Rent',
      description,
      order_id: order.id,
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
        contact: user?.phone || '',
      },
      theme: { color: '#f59e0b' },
      handler: (response) => {
        api
          .post('/payments/verify', {
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          })
          .then((result) => resolve({ paid: true, result }), reject);
      },
      modal: {
        ondismiss: () => reject(new Error('Payment window closed before completion')),
      },
    });
    checkout.on('payment.failed', (resp) => reject(new Error(resp.error?.description || 'Payment failed')));
    checkout.open();
  });
}
