# Zaroorat Business Panel — Route Inventory

## Frontend Routes & Navigation (Hash-Based SPA / Views)
The Business Panel (`business-panel/index.html` & `business-panel/script.js`) operates via view sections toggled through sidebar navigation:

1. **Login View (`#login-section`)**
   - **Route / Trigger**: Default unauthenticated state or logout action.
   - **Components**: Mobile number input (`+91`), OTP request button, OTP verification field.
   - **API Integration**: `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`.

2. **Dashboard View (`#dashboard-section`)**
   - **Route / Trigger**: `#dashboard` (Default on login).
   - **Components**: Metric cards (Listings, Enquiries, Orders), My Businesses list with approval badges, Incoming Customer Orders manager, Customer Enquiries manager.
   - **API Integration**: `GET /api/owner/businesses`, `GET /api/owner/enquiries`, `PATCH /api/owner/enquiries/:id`, `GET /api/owner/orders`, `PATCH /api/owner/orders/:id`.

3. **Catalog & Products View (`#catalog-section`)**
   - **Route / Trigger**: `#catalog` via sidebar.
   - **Components**: Business selector dropdown, catalog item grid, Add/Edit item modal form, stock toggle, image upload widget.
   - **API Integration**: `GET /api/owner/catalog?businessId=...`, `POST /api/owner/catalog`, `PATCH /api/owner/catalog/:id`, `DELETE /api/owner/catalog/:id`, `POST /api/owner/upload`.

4. **Business Registration View (`#register-section`)**
   - **Route / Trigger**: `#register` via sidebar.
   - **Components**: Registration form with Business Name, Category dropdown with search, Owner Name, Mobile/WhatsApp numbers, cascading location selectors (State → City → Area), Full Address, Description, Products/Services list, Pricing info, Image URLs.
   - **API Integration**: `POST /api/businesses`.

5. **Billing & Subscription View (`#billing-section`)**
   - **Route / Trigger**: `#billing` via sidebar.
   - **Components**: Subscription plan cards (Free, Growth, Enterprise), feature comparison, payment gateway trigger.
   - **API Integration**: `GET /api/subscriptions/plans`, `POST /api/owner/subscriptions/create-order`, `POST /api/owner/subscriptions/verify`.

---

## Planned Future Views (Phases B1–B10)
6. **Storefront & Hours View (`#storefront-section`)**: Operating hours scheduler, social links, banner gallery, QR code generator.
7. **Appointments & Services View (`#appointments-section`)**: Calendar scheduler, staff roster, booking slots.
8. **CRM Pipeline View (`#crm-section`)**: Kanban board for enquiries (New, Contacted, Negotiating, Won, Lost).
9. **Quotations & Deals View (`#quotations-section`)**: Price quote builder, counter-offer negotiator.
10. **Invoices & Finance View (`#finance-section`)**: GST invoice generator, payment reconciliation ledger.
11. **Team & Permissions View (`#team-section`)**: Staff role management and permissions.
12. **Analytics & Reports View (`#analytics-section`)**: Sales metrics, conversion funnel, revenue charts.
