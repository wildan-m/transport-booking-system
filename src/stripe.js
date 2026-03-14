const Stripe = require('stripe');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder');

/**
 * Create a Stripe PaymentIntent for a booking.
 *
 * @param {number} amountCents - Amount in cents
 * @param {string} currency - ISO currency code (default: 'usd')
 * @param {object} metadata - Additional metadata to attach to the intent
 * @returns {Promise<Stripe.PaymentIntent>}
 */
async function createPaymentIntent(amountCents, currency = 'usd', metadata = {}) {
  return stripe.paymentIntents.create({
    amount: amountCents,
    currency,
    metadata,
    automatic_payment_methods: { enabled: true },
  });
}

/**
 * Construct and verify a Stripe webhook event from the raw body.
 *
 * @param {Buffer} rawBody - Raw request body
 * @param {string} signature - Stripe-Signature header value
 * @returns {Stripe.Event}
 */
function constructWebhookEvent(rawBody, signature) {
  return stripe.webhooks.constructEvent(
    rawBody,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET || ''
  );
}

module.exports = { stripe, createPaymentIntent, constructWebhookEvent };
