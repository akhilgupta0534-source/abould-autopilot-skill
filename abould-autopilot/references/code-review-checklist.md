# 12-Area Code Review Checklist (abould-code-review + Industry Forensic Audit)

Executed by the Integrator on the merged diff (`main..integration`) before `TEST`. Reference `references/industry-engineering-playbook.md` for `V1–V8` failure vectors.

1. **Contract Alignment & Envelope:** Endpoints, status codes, DTO bounds, and error envelopes (`{ data, meta, errors }` or `contracts/openapi.yaml`) match `contracts/` and client Zod schemas 1:1.
2. **Authentication & Session:** Every protected route validates JWT/session; refresh tokens use httpOnly cookies or hardware secure storage (mobile); no client-trusted role/tenant headers.
3. **Tenant Isolation & IDOR (V7):** Every query/mutation scopes by authenticated `company_id`/`tenantId`/`userId`; zero `findFirst({ where: { isActive: true } })` fallbacks when tenant context is null; paid/admin add-ons gated server-side.
4. **Input & Payload Bounds (V3):** Client Zod + server DTO validation reject malformed inputs with `400`; all arrays (`tags`, `checklist`, `items`) and text fields have explicit max bounds.
5. **State Machine Integrity (V5):** Status transitions validate legal source->target states atomically (`$transaction`); verification-required workflows block direct jumps to `completed`/`approved`.
6. **Database, Indexes & Concurrency (V1, V2, V4):** Hot queries have composite `@@index` entries; zero unindexed multi-table `ILIKE '%...%'` fan-outs; active-record creation (clock-in, bookings, checkout) uses unique constraints/locks (no `TOCTOU` race); list endpoints paginate (`limit <= 100`).
7. **Secrets & PII:** Zero hardcoded secrets, keys, passwords, OTPs, or sensitive `console.log` statements; `.env.example` stays complete per workspace.
8. **Injection, XSS & Rate Limits (V6):** Parameterized ORM/SQL queries; sanitized HTML/URLs (zero `dangerouslySetInnerHTML`/`eval`); auth & write endpoints enforce real-IP rate limits safely behind proxies.
9. **Frontend Wiring, States & Tokens:** Zero hardcoded `useState([...])` seed arrays masquerading as live data—every screen uses typed API services, `design/tokens.json` tokens, and complete loading/empty/error/offline states.
10. **Real-Time & Test Integrity (V8):** WebSocket/SSE rooms are scoped and bounded; unit, concurrency/state-machine, and contract tests exist with zero `.skip`, `.only`, or weakened assertions.
11. **Dependencies & Config:** Lockfiles clean, no installed-but-unwired dead packages, local `E0` defaults safe.
12. **Health, Observability & Seed:** `/api/health` returns `200` with DB connectivity check; global exception filter + structured logging active; seed script is idempotent.
