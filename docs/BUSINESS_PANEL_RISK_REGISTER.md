# Zaroorat Business Panel — Risk Register

## Overview
Identified risks, potential impacts, and mitigation strategies for the Zaroorat Business Panel expansion.

| Risk ID | Risk Description | Impact | Probability | Mitigation Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **R1** | Regression in existing business registration or OTP login flows | High | Low | Maintain rigorous regression test suite (`npm test`) on every phase; preserve existing API contracts. |
| **R2** | Database schema divergence between SQLite and JSON fallback | High | Medium | Ensure all new tables have corresponding JSON serialization/deserialization adapters in `backend/db.js`. |
| **R3** | UI clutter due to supporting diverse category attributes | Medium | High | Use progressive disclosure and conditional field rendering based on active category selection. |
| **R4** | Scope creep affecting non-business portal (`customer-site/`) | High | Low | Strictly enforce module boundaries; do not touch `customer-site/` files. |
| **R5** | Performance degradation with large product catalogs and variants | Medium | Low | Implement pagination, lazy loading, and database indexing on foreign keys (`business_id`). |
| **R6** | Unauthorized data access between competing business owners | High | Low | Enforce strict session validation and business ownership checks on all `/api/owner/*` endpoints. |
