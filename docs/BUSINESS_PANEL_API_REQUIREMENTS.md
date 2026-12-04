# Zaroorat Business Panel — API Requirements

## Existing API Endpoints (`backend/server.js`)

### Authentication & Sessions
- `POST /api/auth/request-otp` — Request 6-digit verification OTP for mobile number.
- `POST /api/auth/verify-otp` — Verify OTP, return access token & set session cookie.
- `POST /api/auth/logout` — Terminate active session.

### Metadata
- `GET /api/locations` — Retrieve cascading location hierarchy (States, Cities, Areas).
- `GET /api/categories` — Retrieve master categories and subcategories (`database/categories.json`).

### Business Listings & Ownership
- `POST /api/businesses` — Register a new business listing.
- `GET /api/owner/businesses` — Retrieve businesses owned by authenticated user.
- `PATCH /api/owner/businesses/:id` — Update business profile details.
- `POST /api/owner/claim` — Claim unverified business ownership via phone OTP.

### Enquiries & Orders
- `GET /api/owner/enquiries` — Retrieve customer enquiries for owned businesses.
- `PATCH /api/owner/enquiries/:id` — Update enquiry status (`new`, `contacted`, `closed`).
- `GET /api/owner/orders` — Retrieve customer purchase/booking orders.
- `PATCH /api/owner/orders/:id` — Update order status (`pending`, `confirmed`, `completed`, `cancelled`).

### Catalog & Inventory
- `GET /api/owner/catalog?businessId=...` — Retrieve catalog items for a business.
- `POST /api/owner/catalog` — Add new catalog item with pricing and stock.
- `PATCH /api/owner/catalog/:id` — Update catalog item details or stock status.
- `DELETE /api/owner/catalog/:id` — Soft-delete catalog item.
- `POST /api/owner/upload` — Upload image file (returns `/uploads/...` URL).

### Subscriptions & Billing
- `GET /api/subscriptions/plans` — List active subscription plans.
- `POST /api/owner/subscriptions/create-order` — Create payment gateway order.
- `POST /api/owner/subscriptions/verify` — Verify payment signature and activate subscription.

---

## Planned New API Endpoints (Phases B1–B10)

### Category Attributes & Profile
- `GET /api/categories/:id/attributes` — Retrieve category-specific attribute schema.
- `PATCH /api/owner/businesses/:id/hours` — Update operating hours and availability.
- `POST /api/owner/businesses/:id/branches` — Add multi-branch locations.

### Variants & Services
- `GET /api/owner/catalog/:id/variants` — Retrieve product size/color variants.
- `POST /api/owner/catalog/:id/variants` — Add product variant.
- `GET /api/owner/appointments` — Retrieve service appointments/slots.
- `POST /api/owner/appointments` — Create/manage service booking slots.

### CRM Pipeline & Quotations
- `PATCH /api/owner/crm/pipeline/:enquiryId` — Update CRM stage (New, Contacted, Negotiating, Won, Lost).
- `POST /api/owner/quotations` — Create custom price quotation for customer.
- `PATCH /api/owner/quotations/:id` — Update quotation status and terms.

### Invoices & Finance
- `POST /api/owner/invoices` — Generate GST-compliant tax invoice for order.
- `GET /api/owner/invoices` — Retrieve tax invoice history and summaries.

### Team & Audit
- `GET /api/owner/team` — List staff members and permissions.
- `POST /api/owner/team` — Invite or add staff member role.
- `DELETE /api/owner/team/:id` — Revoke staff access.
- `GET /api/owner/audit-logs` — Retrieve audit trail of owner/staff actions.
