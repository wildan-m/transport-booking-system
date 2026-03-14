const { Router } = require('express');
const { db } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { createPaymentIntent, constructWebhookEvent } = require('../stripe');

const router = Router();

/**
 * POST /api/bookings
 * Create a booking and initiate a Stripe payment intent.
 * Body: { event_id }
 */
router.post('/', authenticate, async (req, res) => {
  try {
    const { event_id } = req.body;

    if (!event_id) {
      return res.status(400).json({ error: 'event_id is required' });
    }

    // Fetch the event
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(event_id);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    // Check remaining capacity
    const bookedCount = db.prepare(
      "SELECT COUNT(*) AS count FROM bookings WHERE event_id = ? AND status != 'cancelled'"
    ).get(event_id).count;

    if (bookedCount >= event.capacity) {
      return res.status(409).json({ error: 'Event is fully booked' });
    }

    // Check for duplicate active booking
    const existingBooking = db.prepare(
      "SELECT id FROM bookings WHERE user_id = ? AND event_id = ? AND status != 'cancelled'"
    ).get(req.user.id, event_id);

    if (existingBooking) {
      return res.status(409).json({ error: 'You already have a booking for this event' });
    }

    // Create Stripe payment intent
    const paymentIntent = await createPaymentIntent(event.price_cents, 'usd', {
      user_id: String(req.user.id),
      event_id: String(event_id),
    });

    // Insert booking record
    const result = db.prepare(
      'INSERT INTO bookings (user_id, event_id, stripe_payment_intent_id, status) VALUES (?, ?, ?, ?)'
    ).run(req.user.id, event_id, paymentIntent.id, 'pending');

    const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json({
      booking,
      client_secret: paymentIntent.client_secret,
    });
  } catch (err) {
    console.error('Create booking error:', err);
    res.status(500).json({ error: 'Failed to create booking' });
  }
});

/**
 * GET /api/bookings
 * List the authenticated user's bookings.
 */
router.get('/', authenticate, (req, res) => {
  try {
    const bookings = db.prepare(`
      SELECT b.*, e.name AS event_name, e.date AS event_date, e.price_cents
      FROM bookings b
      JOIN events e ON e.id = b.event_id
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC
    `).all(req.user.id);

    res.json({ bookings });
  } catch (err) {
    console.error('List bookings error:', err);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

/**
 * POST /api/bookings/confirm
 * Stripe webhook handler. Confirms booking when payment succeeds.
 * Expects raw body (configured in index.js).
 */
router.post('/confirm', (req, res) => {
  try {
    const sig = req.headers['stripe-signature'];
    if (!sig) {
      return res.status(400).json({ error: 'Missing Stripe signature' });
    }

    const event = constructWebhookEvent(req.body, sig);

    if (event.type === 'payment_intent.succeeded') {
      const paymentIntentId = event.data.object.id;
      db.prepare(
        "UPDATE bookings SET status = 'confirmed' WHERE stripe_payment_intent_id = ?"
      ).run(paymentIntentId);
    }

    if (event.type === 'payment_intent.payment_failed') {
      const paymentIntentId = event.data.object.id;
      db.prepare(
        "UPDATE bookings SET status = 'cancelled' WHERE stripe_payment_intent_id = ?"
      ).run(paymentIntentId);
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(400).json({ error: 'Webhook verification failed' });
  }
});

/**
 * GET /api/admin/bookings
 * List all bookings with optional filters. Admin only.
 * Query params: ?status=confirmed&event_id=1
 */
router.get('/admin', authenticate, authorize('admin'), (req, res) => {
  try {
    let query = `
      SELECT b.*, u.name AS user_name, u.email AS user_email,
             e.name AS event_name, e.date AS event_date
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN events e ON e.id = b.event_id
      WHERE 1=1
    `;
    const params = [];

    if (req.query.status) {
      query += ' AND b.status = ?';
      params.push(req.query.status);
    }
    if (req.query.event_id) {
      query += ' AND b.event_id = ?';
      params.push(req.query.event_id);
    }

    query += ' ORDER BY b.created_at DESC';

    const bookings = db.prepare(query).all(...params);
    res.json({ bookings });
  } catch (err) {
    console.error('Admin list bookings error:', err);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

module.exports = router;
