## ARCHITECT
Read `{run_dir}/plan.md`, `{run_dir}/tasks.json`, and `templates/next-postgres`.
Write `{run_dir}/contracts/openapi.yaml`, `{run_dir}/contracts/schema.prisma`, `{run_dir}/contracts/README.md`, and scaffold `{run_dir}/repo/` from `templates/next-postgres` on an initial commit.

Rules:
- Fix the contract BEFORE any dev agent writes code.
- Every API task in `tasks.json` gets a matching `operationId` in `contracts/openapi.yaml`.
- Every endpoint specifies: auth rule, request schema, response schema, and error responses.
- Generate the typed API client into `repo/web/lib/api.ts` so `frontend` can build immediately against the Prism mock server.
- Finish by running: `npx @redocly/cli lint {run_dir}/contracts/openapi.yaml` (must pass).
- After this gate passes, contracts change ONLY through an explicit `contract_change` task approved and broadcast by the orchestrator.
