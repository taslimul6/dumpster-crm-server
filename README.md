# EcoCollect — API

REST API for **EcoCollect**, a smart waste collection and recycling platform. It handles pickup requests, the operator workflow, payments, recycling records and admin management.

- **Live API:** https://dumpster-crm-server.vercel.app (health check: [`/api/health`](https://dumpster-crm-server.vercel.app/api/health))
- **Web repository:** https://github.com/taslimul6/dumpster-crm-web
- **Live site:** https://dumpster-crm-web.vercel.app

## Tech stack

Node.js · Express · MongoDB (Mongoose) · JWT verification with jose · Stripe · Google Gemini · Vercel Blob

## Authentication

The web app signs users in with Better Auth and issues a JWT. The API verifies it against the web app's public keys. Send it as `Authorization: Bearer <token>`.

## Endpoints

| Path | Access | Purpose |
| --- | --- | --- |
| `/api/health` | Public | Health check |
| `/api/stats` | Public | Platform statistics |
| `/api/categories` | Public | Waste categories and prices |
| `/api/areas` | Public | Service areas |
| `/api/requests` | Customer | Create, view and cancel pickup requests |
| `/api/payments` | Customer | Stripe checkout and payment history |
| `/api/reports` | Customer | Illegal dumping reports |
| `/api/ai` | Customer | Waste assistant chat |
| `/api/profile` | Signed in | Profile image |
| `/api/notifications` | Signed in | Notifications |
| `/api/operator` | Operator | Scheduling, collection, recycling, completion |
| `/api/admin` | Admin | Requests, categories, operators, areas, reports |

## Run locally

Requires Node.js 24, a MongoDB database and the [web app](https://github.com/taslimul6/dumpster-crm-web) for sign in.

```bash
npm install
cp .env.example .env    # then fill in the values
npm run seed            # default waste categories
npm run dev
```

The API listens on http://localhost:5000. `.env.example` describes every variable.

To make a registered user an admin:

```bash
npm run make-admin -- someone@example.com
```

## Payments

Stripe is used in test mode, in BDT. Stripe rejects charges below about 50 US cents (roughly ৳60), so smaller bills cannot currently be paid online.
