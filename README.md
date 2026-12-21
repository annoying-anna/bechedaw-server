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

## Purpose
Informal social-media buy-and-sell groups lack seller verification, structured search, secure online payment, and moderation oversight. This backend provides a centralized, role-based marketplace API with strict authentication, server-side pricing/verification, audit-friendly seller approvals, and real-time analytics.

## Key Features
- **3-Role RBAC (`admin`, `seller`, `user`)** with BetterAuth (MongoDB adapter) and EdDSA/JWKS JWT verification via `jose` (`verifyAuth`, `requireRole`, `requireApprovedSeller`, `requireApprovedSellerOrAdmin`, `optionalAuth`).
- **Moderated Listings & Challenge 2 Search** — Full backend MongoDB search (`title`/`description`), category (ID/name/slug), price range (`$gte`/`$lte`), condition, location, featured filter, sorting (`newest`, `price_asc`, `price_desc`, `popular`), and pagination. Safe soft-archiving when orders reference deleted listings.
- **Seller Onboarding & Approval** — Direct seller registration (`sellerStatus: "pending"`) and buyer upgrade flow via `sellerApplications`. Pending sellers are blocked from seller-only APIs (`403`).
- **Orders & Secure Stripe Checkout** — Server-derived order amounts, unpaid order reuse & buyer cancellation, strict role-based status transitions, raw-body Stripe webhook (`/api/payments/webhook`), idempotent `fulfillPaidSession` with atomic listing sold claim & auto-refund on concurrency race, and admin Stripe refunds.
- **Verified Post-Delivery Reviews & Testimonials** — One review per delivered order (`409` duplicate protection), aggregated seller/listing rating summaries, and public `GET /api/reviews/testimonials`.
- **MongoDB Aggregation Analytics (Challenge 4)** — User, Seller, and Admin dashboard statistics computed strictly using MongoDB aggregation pipelines (`$match`, `$group`, `$project`, `$lookup`, `$sort`, `$facet`).
- **Bechedaw AI Shopping Assistant (Challenge 1)** — Grounded Google Gemini (`@google/genai`) assistant (`POST /api/ai/assistant`) that queries live approved listings/categories before replying and never invents products or prices.
- **In-App Notifications** — Dedicated `notifications` collection with auto-triggers for listing moderation, seller approvals, order placement, payments, and order status updates.
- **Cloudinary File Uploads** — Authenticated memory-buffered uploads (`POST /api/uploads`, max 5MB, `PNG/JPEG/WEBP/PDF`).
- **Security Hardening** — `helmet`, tiered `express-rate-limit` (stricter on `/api/auth` and `/api/ai`), exact `CLIENT_URL` CORS with credentials, and Zod v4 validation across modules.

## Test Credentials (Seeded Accounts)
Populated idempotently by running `npm run seed` (configured via Render / `.env` seed variables):

| Role | Email | Password | Status |
| --- | --- | --- | --- |
| **Admin** | `admin@bechedaw.com` | `AdminPassword123!` | Active |
| **Approved Seller** | `seller@bechedaw.com` | `SellerPassword123!` | `approved` |
| **Buyer (`user`)** | `buyer@bechedaw.com` | `BuyerPassword123!` | Active |

## Deployment (Render)
- **Host:** Render Web Service (`bechedaw-server`)
- **Build Command:** `npm install --include=dev && npm run build`
- **Start Command:** `npm start`
- **Node.js Version:** `24.24.0`
- **Database:** MongoDB Atlas (`bechedaw` database, indexes ensured on startup)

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
| `GEMINI_MODEL` | Gemini model name (default `gemini-2.5-flash`) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Optional admin seed overrides |
| `SEED_SELLER_EMAIL`, `SEED_SELLER_PASSWORD` | Optional seller seed overrides |
| `SEED_BUYER_EMAIL`, `SEED_BUYER_PASSWORD` | Optional buyer seed overrides |

## Local Development
```bash
npm install
cp .env.example .env   # Configure MONGODB_URI, BETTER_AUTH_SECRET, etc.
npm run seed           # Seed Admin, Approved Seller, Buyer, and 6 Categories
npm run dev            # Start dev server with tsx watch
```

## Build & Verify
```bash
npm run typecheck      # tsc --noEmit
npm run build          # Compile TypeScript to dist/
npm start              # Run production server from dist/server.js
```

## npm Packages Used
**Dependencies (`package.json`):**
- `@google/genai` (`^3.12.0`)
- `better-auth` (`^1.7.31`)
- `cloudinary` (`^2.12.0`)
- `cors` (`^2.8.6`)
- `dotenv` (`^18.0.10`)
- `express` (`^5.3.0`)
- `express-rate-limit` (`^8.7.6`)
- `helmet` (`^9.0.0`)
- `jose` (`^6.3.1`)
- `mongodb` (`^7.10.1`)
- `multer` (`^2.5.0`)
- `stripe` (`^23.4.0`)
- `zod` (`^4.6.7`)

**Dev Dependencies (`package.json`):**
- `@types/cors` (`^2.8.19`)
- `@types/express` (`^5.0.6`)
- `@types/multer` (`^2.3.0`)
- `@types/node` (`^26.6.12`)
- `tsx` (`^4.23.16`)
- `typescript` (`^7.1.2`)
