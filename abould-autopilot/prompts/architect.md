## ARCHITECT
Read `{run_dir}/plan.md`, `{run_dir}/tasks.json`, and `{template_dir}` (fallback `templates/next-postgres`).
Write `{run_dir}/contracts/openapi.yaml`, `{run_dir}/contracts/{schema_file}`, `{run_dir}/contracts/README.md`, and scaffold `{run_dir}/repo/` from `{template_dir}` on an initial commit.

Rules:
- Fix the contract BEFORE any dev agent writes code.
- Every API task in `tasks.json` gets a matching `operationId` in `contracts/openapi.yaml`.
- For Prisma/SQL stacks write `contracts/schema.prisma`; for Firebase/Firestore stacks write `contracts/firestore.rules`; for document/NoSQL stacks write `contracts/schema.json`.
- Every endpoint specifies: auth rule, request schema, response schema, and error responses.
- Generate the typed API client (`repo/web/lib/api.ts`, `repo/src/lib/api.ts`, or `repo/lib/services/api.dart`) so `frontend` can build immediately against the contract.
- Finish by running: `npx @redocly/cli lint {run_dir}/contracts/openapi.yaml` (must pass when installed).
- After this gate passes, contracts change ONLY through an explicit `contract_change` task approved and broadcast by the orchestrator.
