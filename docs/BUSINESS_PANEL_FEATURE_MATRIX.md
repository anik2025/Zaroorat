# Zaroorat Business Panel — Feature Matrix

| Module / Feature | Status | Description | Requirements / Gaps |
| :--- | :--- | :--- | :--- |
| **A. Business Registration & Onboarding** | PARTIAL | Basic business details submission | Add dynamic category-specific attribute collection & step wizard |
| **B. Business Identity & Verification** | PARTIAL | `isVerified`, `ownerClaimed`, mobile OTP | GSTIN / PAN document upload & verification badge workflow |
| **C. Dynamic Category/Subcategory** | WORKING | 19 master categories & subcategories in `database/categories.json` | Bind category metadata to registration & attribute UI |
| **D. Category-Specific Attributes** | MISSING | Dynamic attributes per industry | Attribute schema parser & dynamic form builder |
| **E. Business Profile & Storefront** | PARTIAL | Store details, images, description | Operating hours scheduler, social links, banner gallery, QR code |
| **F. Branch & Location Management** | MISSING | Single location per business | Multi-branch and godown management for retail/wholesale chains |
| **G. Product Catalogue** | WORKING | Item CRUD, price, stock status, images | Add multi-image gallery and category filters |
| **H. Product Variants** | MISSING | Single SKU per item | Size, color, material, SKU attribute matrix |
| **I. Product Media Uploads** | WORKING | Base64 image upload to `/uploads/` (up to 3MB) | Multi-file upload and cloud storage integration |
| **J. Services & Appointments** | MISSING | None | Slot booking, staff assignment, consultation calendar |
| **K. Pricing & Wholesale** | MISSING | Flat pricing per item | Tiered wholesale pricing, MOQ, bulk discounts |
| **L. Inventory & Warehouses** | PARTIAL | Stock quantity & low stock threshold | Multi-warehouse tracking, stock transfer, batch numbers |
| **M. Suppliers & Purchase Orders** | MISSING | None | Vendor directory, purchase orders, stock receiving |
| **N. Customer Management (CRM)** | PARTIAL | Basic customer list from enquiries/orders | Customer tags, notes, purchase history, LTV |
| **O. Enquiries & CRM Pipeline** | PARTIAL | Basic list with `new`, `contacted`, `closed` | Kanban pipeline (New → Contacted → Negotiating → Won → Lost) |
| **P. Conversations & Chat** | MISSING | None | Real-time chat messaging between business and customer |
| **Q. Quotations & Negotiations** | MISSING | None | Custom price quotation generator and counter-offer flow |
| **R. Follow-up Management** | MISSING | None | Reminders, callback scheduling, task manager |
| **S. Orders & Fulfilment** | PARTIAL | Order creation & status update | Packing slips, shipping labels, dispatch tracking |
| **T. Shipping & Delivery** | MISSING | None | Delivery partner assignment, shipping rates, live tracking |
| **U. Returns & Refunds** | MISSING | None | Return merchandise authorization (RMA) and refund workflow |
| **V. Invoices & Finance** | MISSING | None | GST-compliant B2B/B2C invoice generation, tax ledgers |
| **W. Payments & Settlements** | PARTIAL | Subscription payment gateway simulation | Order payment reconciliation, payout ledger |
| **X. Subscription & Billing** | WORKING | Tiered plans (Growth, Enterprise) & gateway orders | Plan upgrades, invoicing history, automated renewals |
| **Y. Offers & Coupons** | MISSING | None | Discount coupon creator, flash sales, promo banners |
| **Z. Analytics & Reports** | MISSING | None | Sales reports, enquiry conversion rate, revenue charts |
| **AA. Team & Permissions** | MISSING | Single owner account | Role-based access control (Owner, Manager, Cashier, Delivery) |
| **AB. Notifications & Support** | MISSING | None | SMS/WhatsApp log center, support ticketing |
| **AC. Security & Audit Logs** | PARTIAL | Token auth, session expiry, CORS, rate limiting | Sensitive action audit trail logging |
