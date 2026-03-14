const { Router } = require('express');
const { db } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();

/**
 * GET /api/events
 * List all events. Public endpoint.
 * Query params: ?upcoming=true to filter future events only.
 */
router.get('/', (req, res) => {
  try {
    let query = `
      SELECT e.*,
        e.capacity - COALESCE(
          (SELECT COUNT(*) FROM bookings b WHERE b.event_id = e.id AND b.status != 'cancelled'), 0
        ) AS remaining_capacity
      FROM events e
    `;
    if (req.query.upcoming === 'true') {
      query += " WHERE e.date >= datetime('now')";
    }
    query += ' ORDER BY e.date ASC';

    const events = db.prepare(query).all();
    res.json({ events });
  } catch (err) {
    console.error('List events error:', err);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

/**
 * GET /api/events/:id
 * Get a single event with remaining capacity.
 */
router.get('/:id', (req, res) => {
  try {
    const event = db.prepare(`
      SELECT e.*,
        e.capacity - COALESCE(
          (SELECT COUNT(*) FROM bookings b WHERE b.event_id = e.id AND b.status != 'cancelled'), 0
        ) AS remaining_capacity
      FROM events e WHERE e.id = ?
    `).get(req.params.id);

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    res.json({ event });
  } catch (err) {
    console.error('Get event error:', err);
    res.status(500).json({ error: 'Failed to fetch event' });
  }
});

/**
 * POST /api/events
 * Create a new event. Admin only.
 * Body: { name, description, capacity, price_cents, date }
 */
router.post('/', authenticate, authorize('admin'), (req, res) => {
  try {
    const { name, description, capacity, price_cents, date } = req.body;

    if (!name || !capacity || price_cents == null || !date) {
      return res.status(400).json({ error: 'name, capacity, price_cents, and date are required' });
    }
    if (!Number.isInteger(capacity) || capacity <= 0) {
      return res.status(400).json({ error: 'capacity must be a positive integer' });
    }
    if (!Number.isInteger(price_cents) || price_cents < 0) {
      return res.status(400).json({ error: 'price_cents must be a non-negative integer' });
    }

    const result = db.prepare(
      'INSERT INTO events (name, description, capacity, price_cents, date) VALUES (?, ?, ?, ?, ?)'
    ).run(name, description || null, capacity, price_cents, date);

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ event });
  } catch (err) {
    console.error('Create event error:', err);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

/**
 * PUT /api/events/:id
 * Update an existing event. Admin only.
 */
router.put('/:id', authenticate, authorize('admin'), (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const { name, description, capacity, price_cents, date } = req.body;
    const updated = {
      name: name || existing.name,
      description: description !== undefined ? description : existing.description,
      capacity: capacity || existing.capacity,
      price_cents: price_cents != null ? price_cents : existing.price_cents,
      date: date || existing.date,
    };

    db.prepare(
      'UPDATE events SET name = ?, description = ?, capacity = ?, price_cents = ?, date = ? WHERE id = ?'
    ).run(updated.name, updated.description, updated.capacity, updated.price_cents, updated.date, req.params.id);

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
    res.json({ event });
  } catch (err) {
    console.error('Update event error:', err);
    res.status(500).json({ error: 'Failed to update event' });
  }
});

/**
 * DELETE /api/events/:id
 * Delete an event. Admin only.
 */
router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Event not found' });
    }

    db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
    res.json({ message: 'Event deleted' });
  } catch (err) {
    console.error('Delete event error:', err);
    res.status(500).json({ error: 'Failed to delete event' });
  }
});

module.exports = router;
