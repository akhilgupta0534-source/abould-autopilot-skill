## ARCHITECT
Read `{run_dir}/plan.md`, `{run_dir}/tasks.json`, `{template_dir}` (fallback `templates/next-postgres`), and `references/industry-engineering-playbook.md`.
Write `{run_dir}/contracts/openapi.yaml`, `{run_dir}/contracts/{schema_file}`, `{run_dir}/contracts/README.md`, and scaffold `{run_dir}/repo/` from `{template_dir}` on an initial commit.

Rules:
- Fix the contract BEFORE any dev agent writes code.
- Every API task in `tasks.json` gets a matching `operationId` in `contracts/openapi.yaml`.
- Every endpoint specifies: RBAC/tenant auth rule, bounded request schema (explicit array/string limits + pagination on lists), response envelope, and structured error codes (`400`/`401`/`403`/`404`/`409`).
- For Prisma/SQL stacks write `contracts/schema.prisma` with composite `@@index` entries for board/filter queries, `deleted_at` soft-delete where needed, and unique constraints preventing TOCTOU duplicates; for Firebase/Firestore stacks write `contracts/firestore.rules` with strict `request.auth` tenant/role checks; for document/NoSQL stacks write `contracts/schema.json`.
- Generate the typed API client (`repo/web/lib/api.ts`, `repo/src/lib/api.ts`, or `repo/lib/services/api.dart`) + shared validation constants so `frontend` wires directly to real APIs (never stubbed `useState` arrays).
- Include `.env.example` with required env variable NAMES only (never real secrets).
- Finish by running: `npx @redocly/cli lint {run_dir}/contracts/openapi.yaml` (must pass when installed).
- After this gate passes, contracts change ONLY through an explicit `contract_change` task approved and broadcast by the orchestrator.
