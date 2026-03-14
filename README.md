# Event Registration & Booking System API

A RESTful API for event registration and booking with Stripe payment integration, JWT authentication, and role-based access control. Built with Node.js, Express, and SQLite.

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with your Stripe test key and a JWT secret
npm start
```

## API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account (name, email, password) |
| POST | `/api/auth/login` | Login, receive JWT |

### Events
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/events` | No | List all events |
| GET | `/api/events/:id` | No | Event details + remaining capacity |
| POST | `/api/events` | Admin | Create event |
| PUT | `/api/events/:id` | Admin | Update event |
| DELETE | `/api/events/:id` | Admin | Delete event |

### Bookings
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/bookings` | User | Create booking + payment intent |
| GET | `/api/bookings` | User | List own bookings |
| POST | `/api/bookings/confirm` | Stripe | Webhook for payment confirmation |
| GET | `/api/admin/bookings` | Admin | List all bookings (filterable) |

### Other
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express
- **Database:** SQLite (via better-sqlite3)
- **Auth:** JWT + bcrypt password hashing
- **Payments:** Stripe
- **Security:** Helmet, CORS, role-based access control
