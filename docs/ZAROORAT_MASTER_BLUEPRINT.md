# ZAROORAT MASTER PLATFORM BLUEPRINT
**Version:** 1.0.0  
**Status:** Approved & Active Development  
**Tagline:** India-wide Discovery & Local Commerce Platform (Kota ka har kaam, ek jagah)

---

## 1. Executive Summary & Platform Overview
Zaroorat is an enterprise-grade nationwide local business discovery, lead generation, and direct commerce platform designed for scalable deployment across Indian cities, starting from Kota, Rajasthan. It unifies three core stakeholder portals (Customer, Business Owner, and Admin) over a high-performance, secure backend architecture.

---

## 2. Architecture & Multi-Panel Structure

```
                         +-----------------------------+
                         |       ZAROORAT GATEWAY      |
                         +---------------+-------------+
                                         |
         +-------------------------------+-------------------------------+
         |                               |                               |
+--------v--------+             +--------v--------+             +--------v--------+
| Customer Portal |             | Business Panel  |             |   Admin Panel   |
|  (Discovery &   |             | (Listing & Order|             | (System Control |
|   Commerce)     |             |   Management)   |             |  & Moderation)  |
+--------+--------+             +--------+--------+             +--------+--------+
         |                               |                               |
         +-------------------------------+-------------------------------+
                                         |
                         +---------------v-------------+
                         | Shared Backend & Core APIs  |
                         |  (Auth, DB, Orders, Pay)    |
                         +-----------------------------+
```

---

## 3. Database Schema & Data Models

Zaroorat uses a robust dual-backend persistence layer supporting both transactional JSON datastores and SQLite (`kotamitra.db`).

### Core Tables & Collections:
1. **`businesses`**: Profiles, category, owner details, location (state, city, area, address), coordinates (lat/lng), status (`pending`, `approved`, `rejected`), verification & feature flags, subscription tier.
2. **`categories`**: Hierarchical categories and subcategories with icons and supported features (e.g., Property transaction types, retail products).
3. **`areas`**: Cascading geographical hierarchy (State -> City -> Area catalogue).
4. **`enquiries`**: Direct customer lead generation tied to specific businesses (`new`, `contacted`, `closed`).
5. **`reviews`**: Star ratings (1-5), comments, moderation status (`pending`, `approved`, `rejected`).
6. **`catalog`**: Inventory items per business with name, description, price, stock quantity, stock tracking flags, and image URLs.
7. **`orders`**: Customer cart/order checkouts with items, quantities, pricing, delivery address, and status (`pending`, `confirmed`, `completed`, `cancelled`).
8. **`subscriptions`**: Business owner subscription plans and Razorpay payment gateway integration records.
9. **`sessions`**: Secure HttpOnly token store with TTLs for Admin (24h), Owner (7d), and Customer (7d).

---

## 4. Customer Panel Architecture & Page URLs
The Customer Portal (`/customer-site/`) is designed for fast discovery, cascading location filtering, and direct local commerce.

- **`index.html`** (`/`): Homepage with unified search, category grid, banner spotlights, featured businesses, and location selector modal.
- **`enquiry.html`** (`/customer-site/enquiry.html`): Direct lead submission form for business inquiries.
- **`login.html`** (`/customer-site/login.html`): Mobile OTP authentication modal/page.
- **`orders.html`** (`/customer-site/orders.html`): Customer order history and status tracking.
- **`catalog.html`** (`/customer-site/catalog.html`): Business product/service catalog viewing and cart checkout flow.

---

## 5. Business Panel Architecture & Page URLs
The Business Panel (`/business-panel/`) provides a clean SaaS light-mode interface (Stripe/Linear inspired) for merchants.

- **`index.html`** (`/business-panel/`): Owner dashboard with metric cards (Total Views, Enquiries, Orders, Revenue), quick actions, and recent activity.
- **Listing Management**: Register new business, edit profile, manage operating hours and photos.
- **Enquiries Manager**: Real-time incoming lead view with status update controls (`new` → `contacted` → `closed`).
- **Catalog & Inventory Manager**: Add/edit products, manage stock levels, low-stock threshold alerts, and image uploads.
- **Orders Manager**: Track incoming customer orders, update order status (`pending` → `confirmed` → `completed`).
- **Subscriptions & Billing**: Upgrade to Featured or Verified trust badges via Razorpay.

---

## 6. Admin Panel Architecture & Page URLs
The Admin Panel (`/admin-panel/`) gives complete platform governance and system control.

- **`login.html`** (`/admin-panel/login.html`): Secure administrator authentication.
- **`index.html`** (`/admin-panel/`): Central dashboard featuring:
    - Business Moderation Queue (Approve, Reject, Feature, Verify).
    - Enquiries Monitoring Table (Cross-business lead inspection).
    - Reviews Moderation (Approve/Reject customer feedback).
    - Platform Analytics & System Health.

---

## 7. Authentication, Security & Rate Limiting
- **Persistent Sessions**: Backed by `sessions.json` / SQLite with automatic cleanup of expired tokens.
- **Rate Limiting**: Sliding-window IP rate limiting on sensitive routes (`/api/auth/request-otp`, `/api/admin/login`, `/api/enquiries`, `/api/orders`, `/api/reviews`) returning HTTP 429 on abuse.
- **Security Headers**: Strict CSP, HSTS, X-Content-Type-Options, X-Frame-Options, and CSRF Origin validation on cookie-authenticated requests.
- **Ownership Isolation**: Strict server-side verification ensuring business owners can only access their own listings, enquiries, orders, and catalog items (IDOR protection).

---

## 8. Catalog, Inventory & Stock Tracking
- Full CRUD API for business catalog items (`/api/owner/catalog`).
- Stock tracking toggle (`trackStock`), current stock quantity, and automatic decrementing on successful customer orders.
- Out-of-stock validation preventing orders exceeding available inventory.

---

## 9. Order & Checkout Workflow
- Customer adds items to cart from business catalog.
- Secure POST `/api/orders` validates business status, item availability, stock levels, and server-calculated pricing (preventing price manipulation).
- Orders appear instantly in the business owner panel for fulfillment.

---

## 10. Reviews & Ratings System
- Customers submit 1–5 star ratings and reviews for approved businesses.
- Admin moderation queue (`/api/admin/reviews`). Approved reviews automatically recalculate business average ratings and review counts.

---

## 11. Payments & Subscriptions
- Subscription plans: Featured Listing (₹999/mo) and Verified Trust Badge (₹2,499/yr).
- Integration with Razorpay API (with test-safe dry-run fallback for development and testing).

---

## 12. Geocoding & Location Hierarchy
- Cascading location data (`database/locations.json`) covering State → City → Area.
- Haversine distance calculation (`distanceKm`) for location-based sorting and radius filtering in search queries.

---

## 13. API Endpoints Reference

### Public APIs
- `GET /api/health` — System status & uptime
- `GET /api/areas` — City area catalogue
- `GET /api/locations` — Cascading location tree
- `GET /api/categories` — Business categories & subcategories
- `GET /api/businesses` — Approved business listing discovery (supports filtering by q, category, area, city, state, lat, lng, radius)
- `GET /api/search/unified` — Combined business and product search
- `GET /api/businesses/:id/catalog` — Public business catalog
- `GET /api/businesses/:id/reviews` — Approved business reviews and ratings summary
- `POST /api/enquiries` — Submit customer enquiry
- `POST /api/orders` — Place customer order

### Auth APIs
- `POST /api/auth/request-otp` — Request mobile OTP
- `POST /api/auth/verify-otp` — Verify OTP & issue session token
- `POST /api/auth/logout` — Customer/Owner logout
- `POST /api/admin/login` — Admin authentication
- `POST /api/admin/logout` — Admin logout

### Owner APIs (`requireOwner`)
- `GET /api/owner/businesses` — Owned business listings
- `PATCH /api/owner/businesses/:id` — Update business profile
- `POST /api/owner/claim` — Claim business ownership
- `GET /api/owner/enquiries` — Owned business leads
- `PATCH /api/owner/enquiries/:id` — Update enquiry status
- `GET /api/owner/orders` — Business orders
- `PATCH /api/owner/orders/:id` — Update order status
- `GET /api/owner/catalog` — Business catalog items
- `POST /api/owner/catalog` — Add catalog item
- `PATCH /api/owner/catalog/:id` — Update catalog item
- `DELETE /api/owner/catalog/:id` — Delete catalog item
- `POST /api/owner/upload` — Image upload (`/uploads/`)
- `POST /api/owner/subscriptions/create-order` — Create payment order
- `POST /api/owner/subscriptions/verify` — Verify subscription payment

### Admin APIs (`requireAdmin`)
- `GET /api/admin/me` — Admin session info
- `GET /api/businesses?status=all` — Admin listing inspection
- `PATCH /api/businesses/:id` — Approve/Reject/Verify/Feature business
- `GET /api/enquiries` — All platform enquiries
- `PATCH /api/enquiries/:id` — Admin update enquiry
- `GET /api/admin/reviews` — All reviews
- `PATCH /api/admin/reviews/:id` — Approve/Reject review

---

## 14. Testing Strategy (`zaroorat-test.js`)
As per platform requirements, a comprehensive new test suite (`backend/zaroorat-test.js`) will run alongside existing regression tests (`npm test`), covering:
1. End-to-end user discovery and search filtering.
2. Mobile OTP request & verification flow.
3. Business owner claim and profile updates.
4. Customer cart ordering and inventory stock reduction.
5. Review submission and admin moderation.
6. Admin approval and subscription verification.

---

## 15. Deployment & Production Readiness
- Zero external runtime dependencies (native Node.js HTTP server).
- Environment variable configuration for production credentials and payment keys.
- Robust error handling and security headers.

---

## 16. Codebase Audit Findings (Current Foundation)
- **Status**: Excellent. All 22 existing integration and unit test suites pass successfully.
- **Foundation**: Zero-dependency Node.js HTTP backend with SQLite + JSON fallback persistence, secure session cookies, sliding-window rate limiting, and fully styled portals (Customer dark glass, Business light-mode SaaS, Admin console dark).

---

## 17. Development Roadmap & Execution Phases

| Phase | Milestone | Status |
| :--- | :--- | :--- |
| **Phase 0** | Master Blueprint & Audit (`docs/ZAROORAT_MASTER_BLUEPRINT.md`) | **Completed** |
| **Phase 1** | Shared Backend & Navigation Enhancements | Next |
| **Phase 2** | Customer Portal Enhancement & `zaroorat-test.js` Suite | Upcoming |
| **Phase 3** | Business Panel SaaS Polish & Order Flow | Upcoming |
| **Phase 4** | Admin Governance Portal | Upcoming |
| **Phase 5** | End-to-End Platform Integration & Launch | Upcoming |
