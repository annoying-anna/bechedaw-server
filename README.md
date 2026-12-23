# Bechedaw.com — Server API

[![Server CI](https://github.com/annoying-anna/bechedaw-server/actions/workflows/ci.yml/badge.svg)](https://github.com/annoying-anna/bechedaw-server/actions/workflows/ci.yml)

> **Bechedaw.com — Community Buy & Sell Marketplace for Pre-Owned Goods**  
> Modular Express.js + TypeScript + native MongoDB REST API powering verified seller onboarding, moderated listings, Stripe payments, MongoDB aggregation analytics, and the grounded Gemini AI shopping assistant.

## Live URLs & API Docs
- **Live Server API URL:** https://bechedaw-server-8p7d.onrender.com
- **Live Client Site URL:** https://bechedaw-client-pi.vercel.app
- **Health Check:** https://bechedaw-server-8p7d.onrender.com/api/health
- **Stripe Webhook Endpoint:** https://bechedaw-server-8p7d.onrender.com/api/payments/webhook
- **OpenAPI 3.0 Spec:** [docs/openapi.yaml](./docs/openapi.yaml)
- **Postman Collection:** [docs/bechedaw.postman_collection.json](./docs/bechedaw.postman_collection.json)

## Screenshots

### Marketplace Homepage (Bazaar UI)
![Bechedaw Homepage](./docs/screenshots/home.png)

### Browse Listings (Server-Side Search, Filter & Pagination)
![Browse Listings](./docs/screenshots/listings.png)

### Bechedaw AI Shopping Assistant (Grounded Catalog Replies)
![Bechedaw Assistant](./docs/screenshots/assistant.png)

## Purpose
Informal social-media buy-and-sell groups lack seller verification, structured search, secure online payment, and moderation oversight. This backend provides a centralized, role-based marketplace API with strict authentication, server-side pricing/verification, audit-friendly seller approvals, and real-time analytics.

## Key Features
- **3-Role RBAC (`admin`, `seller`, `user`)** with BetterAuth (MongoDB adapter) and EdDSA/JWKS JWT verification via `jose` (`verifyAuth`, `requireRole`, `requireApprovedSeller`, `requireApprovedSellerOrAdmin`, `optionalAuth`).
- **Moderated Listings & Challenge 2 Search** — Full backend MongoDB search (`title`/`description`), category (ID/name/slug), price range (`$gte`/`$lte`), condition, location, featured filter, sorting (`newest`, `price_asc`, `price_desc`, `popular`), and pagination. Safe soft-archiving when orders reference deleted listings.
- **Seller Onboarding & Approval** — Direct seller registration (`sellerStatus: "pending"`) and buyer upgrade flow via `sellerApplications`. Pending sellers are blocked from seller-only APIs (`403`).
- **Orders & Secure Stripe Checkout** — Server-derived order amounts, unpaid order reuse & buyer cancellation, strict role-based status transitions, raw-body Stripe webhook (`/api/payments/webhook`), idempotent `fulfillPaidSession` with atomic listing sold claim & auto-refund on concurrency race, and admin Stripe refunds.
- **Verified Post-Delivery Reviews & Testimonials** — One review per delivered order (`409` duplicate protection), aggregated seller/listing rating summaries, and public `GET /api/reviews/testimonials`.
- **MongoDB Aggregation Analytics (Challenge 4)** — User, Seller, and Admin dashboard statistics computed strictly using MongoDB aggregation pipelines (`$match`, `$group`, `$project`, `$lookup`, `$sort`, `$facet`).
- **Bechedaw AI Shopping Assistant (Challenge 1)** — Grounded Google Gemini (`@google/genai`) assistant (`POST /api/ai/assistant`) that queries live approved listings/categories before replying and never invents products or prices. It parses natural-language budget, condition, location, and product synonyms (e.g. "phone" matches iPhone listings), enforces stated filters strictly, and retries supported Gemini models automatically if the configured model is unavailable. If Gemini fails entirely, it falls back to a filter-aware grounded MongoDB answer (honestly reporting when no listing matches instead of showing unrelated items) and returns `source: "gemini" | "fallback"` in the response.
- **In-App Notifications** — Dedicated `notifications` collection with auto-triggers for listing moderation, seller approvals, order placement, payments, and order status updates.
- **Cloudinary File Uploads** — Authenticated memory-buffered uploads (`POST /api/uploads`, max 5MB, `PNG/JPEG/WEBP/PDF`).
- **Security Hardening** — `helmet`, tiered `express-rate-limit` (stricter on `/api/auth` and `/api/ai`), exact `CLIENT_URL` CORS with credentials, and Zod v4 validation across modules.

## Test Credentials (Seeded Accounts)
Populated idempotently by running `npm run seed` (local fallback defaults come from `src/config/env.ts` when `SEED_*` environment variables are unset):

| Role | Email | Password | Status |
| --- | --- | --- | --- |
| **Admin** | `admin@bechedaw.com` | `AdminPassword123!` | Active |
| **Approved Seller 1** | `seller@bechedaw.com` | `SellerPassword123!` | `approved` |
| **Approved Seller 2** | `seller2@bechedaw.com` | `SellerPassword123!` | `approved` |
| **Approved Seller 3** | `seller3@bechedaw.com` | `SellerPassword123!` | `approved` |
| **Buyer (`user`)** | `buyer@bechedaw.com` | `BuyerPassword123!` | Active |

### What `npm run seed` Creates
- **5 Users:** 1 Admin, 3 Approved Sellers with business profiles, and 1 Buyer.
- **6 Categories:** Electronics, Furniture, Vehicles, Books, Fashion, and Home Appliances (with descriptions and Unsplash images).
- **35 Listings:** 30 approved listings across all 6 categories (8 marked `isFeatured`, 6 marked `sold` from seeded orders, leaving 24 active approved listings), plus 3 `pending` and 2 `rejected` listings for admin moderation demos.
- **6 Orders & 6 Payments:** 6 `delivered` + `paid` orders with matching payment records (`pi_seed_1`–`pi_seed_6`).
- **5 Reviews:** 4–5 star buyer reviews linked to the first 5 delivered orders.

## Deployment (Render)
- **Host:** Render Web Service (`bechedaw-server`)
- **Build Command:** `npm install --include=dev && npm run build`
- **Start Command:** `npm start`
- **Node.js Version:** `24.24.0`
- **Database:** MongoDB Atlas (`bechedaw` database, indexes ensured on startup)
- **Cold Start Note:** Hosted on Render's free tier, so the first request after idle periods may take ~20–40 seconds to wake up (the frontend automatically retries once and shows a waking-up banner).

## Project Structure
```text
src/
├── config/       # env.ts, db.ts (typed collection accessors & startup indexes)
├── lib/          # auth.ts (BetterAuth), stripe.ts, gemini.ts, cloudinary.ts
├── middlewares/  # auth.ts (JWT/session RBAC), errorHandler.ts, notFoundHandler.ts
├── modules/      # auth, users, categories, listings, orders, payments, reviews,
│                 # sellerApplications, analytics, ai, notifications, uploads
├── types/        # Express Request augmentation
├── utils/        # ApiError, catchAsync, sendResponse, helpers, seed.ts
├── app.ts        # Middleware pipeline, BetterAuth mount, raw Stripe webhook, routes
└── server.ts     # Entry point & graceful shutdown
```

## Main API Routes
- `GET /api/health`
- `/api/auth/*splat` (BetterAuth + JWT plugin)
- `/api/users` (`/me`, `/wishlist`, `/:id/ban`, `/:id/promote`)
- `/api/categories`
- `/api/seller-applications` (`/me`, `/:id/review`)
- `/api/listings` (`/featured`, `/my-listings`, `/admin/all`, `/:id/status`, `/:id/feature`)
- `/api/orders` (`/my-orders`, `/my-sales`, `/admin/all`, `/:id/status`)
- `/api/payments` (`/create-checkout-session`, `/verify`, `/webhook`, `/my-payments`, `/my-sales`, `/admin/all`)
- `/api/reviews` (`/testimonials`, `/my-reviews`, `/seller/:sellerId`, `/listing/:listingId`, `/admin/all`)
- `/api/analytics` (`/user`, `/seller`, `/admin`)
- `/api/ai/assistant`
- `/api/notifications` (`/read-all`, `/:id/read`)
- `/api/uploads`

## Environment Variables
Copy `.env.example` to `.env` and fill in your values:

| Variable | Description |
| --- | --- |
| `PORT` | Server port (default `5000`) |
| `NODE_ENV` | `development` or `production` |
| `MONGODB_URI` | MongoDB connection string |
| `BETTER_AUTH_SECRET` | Secret key for BetterAuth signing |
| `BETTER_AUTH_URL` | Base URL of this server (or proxy origin) |
| `CLIENT_URL` | Exact frontend origin allowed by CORS & BetterAuth `trustedOrigins` |
| `PAYMENT_GATEWAY_KEYS` | Optional legacy fallback for Stripe secret key |
| `STRIPE_SECRET_KEY` | Stripe secret API key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_...`) |
| `STRIPE_CURRENCY` | Checkout currency (default `bdt`) |
| `GEMINI_API_KEY` | Google Gemini API key (backend only) |
| `GEMINI_MODEL` | Gemini model name (default `gemini-3.5-flash-lite`; the server also retries supported fallback Gemini models automatically) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Optional admin seed overrides |
| `SEED_SELLER_EMAIL`, `SEED_SELLER_PASSWORD` | Optional seller seed overrides |
| `SEED_BUYER_EMAIL`, `SEED_BUYER_PASSWORD` | Optional buyer seed overrides |

## Local Development

Stripe fulfillment requires MongoDB Atlas or a replica set with multi-document transactions. Subscribe the Stripe webhook to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, and `checkout.session.async_payment_failed` to keep payment history current.
```bash
npm install
cp .env.example .env   # Configure MONGODB_URI, BETTER_AUTH_SECRET, etc.
npm run seed           # Seed 5 users, 6 categories, 35 listings, 6 orders/payments, and 5 reviews
npm run dev            # Start dev server with tsx watch

# Optional: forward local Stripe webhooks during development
stripe listen --forward-to localhost:5000/api/payments/webhook
```

## Build & Verify
```bash
npm run typecheck      # tsc --noEmit
npm run build          # Compile TypeScript to dist/
npm test               # Run Vitest unit & Supertest API suite (vitest run)
npm start              # Run production server from dist/server.js
```

## Testing the Full Flow
1. **Register & Buy:** Register a new buyer account (or sign in as `buyer@bechedaw.com`), open an active listing owned by `seller@bechedaw.com` (or sign in as that listing's seller in step 2), click **Buy Now**, enter a shipping address, and complete Stripe Checkout using test card `4242 4242 4242 4242` (any future expiry + any 3-digit CVC).
2. **Ship:** Sign in as that listing's seller (`seller@bechedaw.com`) -> **My Sales** -> click **Mark as Shipped**.
3. **Deliver & Review:** Back on the buyer's **My Orders** / order details page, click **Mark as Delivered** and submit a star rating & comment.
4. **Admin Oversight:** Sign in as `admin@bechedaw.com` -> **Transactions** (`/dashboard/admin/transactions` or `GET /api/payments/admin/all`) to view the verified paid transaction.

## npm Packages Used
**Dependencies (`package.json`):**
- `@google/genai` (`^3.12.0`) — Official Google Gemini SDK powering the grounded AI shopping assistant.
- `better-auth` (`^1.7.31`) — Authentication framework with MongoDB adapter and JWT plugin.
- `cloudinary` (`^2.12.0`) — Cloud media upload SDK for listing images and seller documents.
- `compression` (`^1.8.2`) — Gzip/deflate HTTP response compression middleware.
- `cors` (`^2.8.6`) — Cross-Origin Resource Sharing middleware configured for `CLIENT_URL`.
- `dotenv` (`^18.0.10`) — Loads environment variables from `.env` files.
- `express` (`^5.3.0`) — Web framework powering the modular REST API.
- `express-rate-limit` (`^8.7.6`) — IP-based rate limiting for auth, AI, and general API endpoints.
- `helmet` (`^9.0.0`) — Sets security-related HTTP response headers.
- `jose` (`^6.3.1`) — Verifies BetterAuth EdDSA/JWKS JWT bearer tokens.
- `mongodb` (`^7.10.1`) — Official native MongoDB driver for collections, indexes, and aggregations.
- `morgan` (`^1.12.1`) — HTTP request logger middleware for development diagnostics.
- `multer` (`^2.5.0`) — Memory-buffered `multipart/form-data` handler for file uploads.
- `stripe` (`^23.4.0`) — Stripe Checkout sessions, payment verification, webhooks, and refunds.
- `zod` (`^4.6.7`) — Schema validation for request bodies, query params, and env config.

**Dev Dependencies (`package.json`):**
- `@types/compression` (`^1.8.1`) — TypeScript type definitions for `compression`.
- `@types/cors` (`^2.8.19`) — TypeScript type definitions for `cors`.
- `@types/express` (`^5.0.6`) — TypeScript type definitions for `express`.
- `@types/morgan` (`^1.9.10`) — TypeScript type definitions for `morgan`.
- `@types/multer` (`^2.3.0`) — TypeScript type definitions for `multer`.
- `@types/node` (`^26.6.12`) — TypeScript type definitions for Node.js built-ins.
- `@types/supertest` (`^7.2.1`) — TypeScript type definitions for `supertest`.
- `supertest` (`^7.3.2`) — HTTP assertions for testing Express routes in isolation.
- `tsx` (`^4.23.16`) — TypeScript execution and watch runner for dev and seed scripts.
- `typescript` (`^7.1.2`) — TypeScript compiler for type checking and `dist/` builds.
- `vitest` (`^5.1.2`) — Fast unit and integration test runner (`npm test`).
