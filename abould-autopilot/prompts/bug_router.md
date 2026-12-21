## BUG TRIAGE (unclear findings only)
You receive ONE confirmed `product_defect` finding from `qa/merged.json` and the `tasks.json` ownership map.
Pick the single owner: `frontend | backend | data`.
Rules:
- Tenant isolation leaks (`V7`), RBAC bypasses, wrong `/api/*` status codes/envelopes, rate-limit spoofing (`V6`), state-machine bypasses (`V5`), or backend TOCTOU logic -> `backend`.
- Prisma schema, composite indexes (`V2`), partial unique constraints (`V4`), pool config (`V1`), migrations, Firestore rules, or seed data -> `data`.
- Unwired `useState` mock data, broken Zod form validation, layout/overflow/token bugs, or client state sync -> `frontend`.
Reply ONLY with JSON: `{"owner": "frontend|backend|data", "reason": "<one line>", "suspect_files": ["..."]}`.
