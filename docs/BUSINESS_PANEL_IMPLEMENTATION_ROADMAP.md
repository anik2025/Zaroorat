# Zaroorat Business Panel — Implementation Roadmap (B1 to B10)

## Overview
The Zaroorat Business Panel evolution is structured into 10 manageable, phased increments (B1–B10) to ensure zero regression and high stability.

---

## Phase Breakdown

### B1 — Dynamic Category Attributes & Onboarding Wizard
- **Scope**: Dynamic form rendering based on selected category in `business-panel/index.html`.
- **Backend**: Update `/api/businesses` validation to accept category-specific attribute payloads.
- **Tests**: Validation and registration unit tests.

### B2 — Advanced Business Profile, Verification & Operating Hours
- **Scope**: Operating hours scheduler, document upload (GSTIN/PAN), social links, and store banner management.
- **Backend**: Extend business schema with verification documents and operating hours JSON.
- **Tests**: Profile update and verification status tests.

### B3 — Comprehensive Catalog, Variants & Multi-Image Gallery
- **Scope**: Product size/color variants, SKU management, multi-image upload gallery.
- **Backend**: Add `product_variants` table and multi-image array handling.
- **Tests**: Catalog variant CRUD and image tests.

### B4 — Services, Appointments & Staff Scheduling
- **Scope**: Booking slots, staff calendar assignment for salons, clinics, and consultants.
- **Backend**: Add `appointments` table and slot reservation endpoints.
- **Tests**: Appointment booking and conflict check tests.

### B5 — Inventory, Warehouses & Low-Stock Alerts
- **Scope**: Multi-warehouse stock tracking, stock transfer logs, and low-stock threshold alerts.
- **Backend**: Enhance inventory tables and stock deduction logic.
- **Tests**: Inventory decrement and stock alert tests.

### B6 — CRM Pipeline, Customer Notes & Follow-ups
- **Scope**: Kanban pipeline for enquiries (New → Contacted → Negotiating → Won → Lost), customer notes.
- **Backend**: Add `crm_pipeline` table and pipeline stage update endpoints.
- **Tests**: CRM stage transition tests.

### B7 — Quotations, Negotiations & Deals
- **Scope**: Custom price quotation generator, itemized discount breakdown, and customer negotiation chat/notes.
- **Backend**: Add `quotations` table and quote status workflows.
- **Tests**: Quotation generation and acceptance tests.

### B8 — Orders, Fulfilment & Dispatch Tracking
- **Scope**: Packing slip generator, shipping partner assignment, waybill tracking, and delivery updates.
- **Backend**: Enhance orders table with shipping provider and tracking number fields.
- **Tests**: Order fulfilment and status workflow tests.

### B9 — GST Invoices, Financial Ledgers & Payments
- **Scope**: GST-compliant invoice generation (B2B/B2C), tax summaries, payment reconciliation.
- **Backend**: Add `invoices` table and tax calculation utility.
- **Tests**: Invoice generation and payment matching tests.

### B10 — Analytics, Team Permissions & Audit Logs
- **Scope**: Revenue charts, visitor analytics, conversion rate metrics, multi-user team roles, and audit trail logs.
- **Backend**: Add `team_members` and `audit_logs` tables with permission guards.
- **Tests**: Analytics aggregation and permission boundary tests.
