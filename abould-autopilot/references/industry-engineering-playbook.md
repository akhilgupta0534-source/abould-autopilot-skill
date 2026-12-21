# Industry-Grade Engineering & Chaos Playbook

Distilled production standards for multi-tenant SaaS, API, and mobile apps (from TaskFlow Pro architectural specifications, forensic audit resolutions, and chaos/breakpoint testing).

---

## 1. Multi-Tenancy, RBAC & Zero-Fallback Guards
- **Row-Level Tenant Isolation:** Every tenant-owned query/mutation MUST scope by authenticated `company_id` / `tenantId` extracted from the verified JWT/session—never from client request bodies or query params.
- **Ban Ambiguous Tenant Fallbacks (Vector V7):** Never fall back to `findFirst({ where: { isActive: true } })` when tenant context is missing; fail closed with `401` / `403`.
- **Backend Guard Enforcement:** Frontend role checks only control visibility; every endpoint enforces role + permission + ownership (`IDOR`) guards server-side.
- **Plan / Feature Entitlements:** Paid tiers and add-ons (white-label, custom domain, billing gateways, webhooks) must be gated in backend middleware/guards, never solely in UI toggles.

## 2. Database Performance, Composite Indexes & Atomic Concurrency
- **Hot-Path Composite Indexes:** Add composite indexes for every board, inbox, and tenant-filtered query (e.g., `@@index([projectId, status])`, `@@index([userId, companyId])`, `@@index([tenantId, createdAt])`).
- **Ban Unindexed Search Fan-Outs (Vector V2):** Never run unindexed `ILIKE '%q%'` across 4+ tables in `Promise.all`; use indexed prefix/FTS/trigram (`pg_trgm`) queries with `limit` caps.
- **Prevent TOCTOU Race Conditions (Vector V4):** Endpoints that enforce uniqueness on active records (clock-in, active session, checkout, booking slot) MUST use a PostgreSQL partial unique index or `SELECT ... FOR UPDATE` / `$transaction`—never `findFirst` followed by `create`.
- **Pool & N+1 Protection (Vector V1):** Cap list queries with pagination (`page`, `limit <= 100`), avoid unbounded deep `include` chains, and keep transactions short.

## 3. Deterministic State Machines & Verification Gates
- **Enforce Legal Transitions (Vector V5):** Workflow entities (tasks, orders, payouts, tickets) MUST validate transitions via an explicit server-side transition table inside an atomic transaction.
- **No Verification Bypass:** When `verificationRequired: true`, direct transitions from `backlog` / `assigned` / `in_progress` / `changes_requested` to `approved` / `completed` MUST throw `400 Bad Request`.

## 4. Full-Stack Parity, Real-Time & Zero Dead Code
- **Zero Disconnected UIs:** Every daily-use page/screen MUST call typed API service modules backed by real endpoints—never ship `useState([...])` hardcoded seed arrays in place of API integration.
- **Dual Validation Parity:** Mirror backend DTO / OpenAPI rules (`class-validator` / Zod) with client-side Zod schemas so forms show field-level errors before hitting the network.
- **Bound Payloads (Vector V3):** Every array field (`tags`, `checklist`, `items`) and text body MUST enforce explicit `@ArrayMaxSize` / `.max()` bounds.
- **Real-Time & Rate-Limit Hygiene (Vectors V6, V8):** Do not leave unused Socket.IO/BullMQ dependencies unwired; bound broadcast fan-outs to scoped rooms; never blindly trust `X-Forwarded-For` without proxy depth configuration.

## 5. Mobile & Cross-Platform Readiness
- Store auth tokens in hardware-backed secure storage (`Keychain` / `Keystore` / `flutter_secure_storage`), never plaintext `AsyncStorage` or `SharedPreferences`.
- Handle silent token refresh, biometric/session restore, offline/retry banners, and role-gated navigation cleanly.

## 6. Chaos & Breakpoint Audit Matrix (`V1–V8`)
Integrator and Tester verify these 8 vectors before `RELEASE`:
1. **V1:** DB connection pool saturation under concurrent lists/reports.
2. **V2:** Unindexed `ILIKE` search fan-out saturation.
3. **V3:** Unbounded JSON/array payload heap spike.
4. **V4:** Concurrent duplicate creation (`TOCTOU` race).
5. **V5:** Concurrent conflicting state-machine transition race.
6. **V6:** Rate-limiter IP spoofing (`X-Forwarded-For` bypass).
7. **V7:** Cross-tenant leak via null-context fallback.
8. **V8:** Unbounded WebSocket / SSE room broadcast flood.
