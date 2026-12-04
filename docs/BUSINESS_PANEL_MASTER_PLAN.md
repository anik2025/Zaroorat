# Zaroorat Business Panel — Master Plan

## Executive Summary
This document establishes the master architectural plan for expanding the **Zaroorat Business Panel** into a robust, all-business SaaS platform supporting every business category across India (Retail, Wholesale, Manufacturing, Food & Dining, Healthcare, Education, Real Estate, Professional Services, and more).

## Scope & Principles
- **Scope**: Dedicated exclusively to the `business-panel/` frontend and required backend/database enhancements (`backend/`, `database/`).
- **Zero Disruption**: Preserve existing working features, authentication flows, and real business data. No changes to `customer-site/`.
- **Guided Phased Approach**: Structured execution from B1 through B10.

## Core Architectural Pillars
1. **Universal Business Type Support**: Dynamic attribute rendering based on category.
2. **Modular SaaS UI/UX**: Clean light-mode design (Shopify/Amazon/Zoho inspired) with responsive sidebar and card sheets.
3. **Robust Backend & Persistence**: Native Node.js HTTP server backed by SQLite (WAL mode) with atomic JSON fallback.
4. **Comprehensive Lifecycle**: From registration and verification to catalog management, CRM pipeline, quotations, orders, invoices, and analytics.
