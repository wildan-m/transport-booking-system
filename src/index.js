const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { init } = require('./db');

const authRoutes = require('./routes/auth');
const eventRoutes = require('./routes/events');
const bookingRoutes = require('./routes/bookings');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Security middleware ---
app.use(helmet());
app.use(cors());

// --- Stripe webhook route needs raw body, so mount it BEFORE json parser ---
app.post(
  '/api/bookings/confirm',
  express.raw({ type: 'application/json' }),
  bookingRoutes
);

// --- Body parsing for all other routes ---
app.use(express.json());

// --- Health check ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// --- API routes ---
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);

// --- Global error handler ---
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// --- Initialize database and start server ---
init();
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

module.exports = app;
