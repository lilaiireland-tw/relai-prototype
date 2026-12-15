# ReLai Codex Engineering Rules

## 1. Source of Truth

Before implementation, consult the following sources in order:

1. `AGENTS.md`
2. Assigned GitHub Issue
3. `README.md`
4. `ReLai_PRD_v3.4.md`

Read the relevant sections needed for the assigned task. Avoid repeatedly reading unchanged documents or loading entire documents when targeted sections are sufficient.

If documents conflict, use the following authority:

- **Product requirements:** PRD
- **Infrastructure and implementation:** README
- **Task scope and acceptance criteria:** Assigned GitHub Issue
- **Engineering workflow and safety:** AGENTS.md

If a conflict materially affects implementation, report it before proceeding. Do not silently override explicit requirements.

---

## 2. Internal Beta workflow

Use one branch from the latest develop and one PR per issue targeting develop.
Read only relevant code, implement the smallest change and check it once.
For documentation inspect the diff only. For code choose the cheapest relevant
check. Add targeted checks for high-risk changes to auth, permissions, quotas,
migrations or data integrity. Keep existing tests and GitHub CI. Let CI run
full suites and address only actual failures. No routine local regression,
independent review, audit, release gates or separate reports.

Keep PRs to changes, actual checks and known issues. When requested by the PO,
Chat leaves a short conclusion and necessary corrections on the PR. The PO
merges unless explicitly delegated and owns final acceptance. Never force push,
discard unrelated changes or modify production without explicit authorization.

### Branch Policy

- `develop`: integration and staging
- `main`: production
- `feature/*`: feature development
- `fix/*`: bug fixes
- `chore/*`: maintenance and tooling

Feature branches must originate from the latest `develop` unless the assigned Issue explicitly specifies otherwise.

---

## 4. Architecture

ReLai v1 uses:

- React
- TypeScript
- Vite
- React Router
- Cloudflare Workers
- Hono
- Cloudflare D1
- Gemini API for AI functionality

### Application Paths

Production application:

`/relaiapp`

API prefix:

`/relaiapp/api/v1/*`

### Architecture Rules

- Keep the existing Cloudflare-native architecture.
- Use Cloudflare Worker as the backend runtime.
- Keep API handlers thin.
- Reuse existing typed D1 repositories.
- Use prepared statements for database operations.
- Keep authentication and authorization server-side.
- Scope user-owned data access to the authenticated user.
- Preserve existing API contracts unless explicitly changed by the Issue.
- Preserve existing UI conventions unless the Issue requires a change.
- Avoid unnecessary services, layers, and dependencies.

Do not introduce FastAPI, PostgreSQL, Supabase, or another backend architecture for new ReLai v1 functionality.

---

## 5. Environment and Security

### Environment Mapping

| Branch | Environment | Database |
|---|---|---|
| `develop` | Staging | `relai-staging-db` |
| `main` | Production | `relai-prod-db` |

### Mandatory Safety Rules

Never:

- Bind `develop` to `relai-prod-db`.
- Bind production to `relai-staging-db`.
- Run destructive production database commands.
- Apply production migrations without explicit Product Owner approval.
- Delete Cloudflare resources.
- Modify production routes or infrastructure without authorization.
- Expose credentials, API keys, session tokens, cookies, or secrets.
- Commit secrets or environment-specific credentials.
- Weaken authentication, authorization, or input validation.
- Use client-supplied `user_id` as the authorization source.
- Perform remote database writes without the authorization required by the Issue.

### P0 Remote Cloudflare Access Guard (Issue #95)

Effective 2026-11-02, routine development, debugging, builds, tests and CI must not access Cloudflare staging or production resources. Without specific Product Owner authorization, do not make any remote Cloudflare API request, remote D1 read or write, remote schema verification, live Worker/API check, remote migration, Wrangler tail/deploy call, Queue/R2 operation, or remote import/seed. Read-only operations can still consume D1 row-read quota.

- Use only isolated local D1, mocked services, simulated Queue/R2 and local browser services for routine work.
- Routine Codex execution must have empty Cloudflare, Google and Gemini credential variables, no accessible authenticated Wrangler profile, and no secret bindings in local Worker processes. Repository wrappers clear process credentials, isolate Wrangler state and block non-loopback Node network access; local Worker configs exclude `.dev.vars` secrets, and CI asserts empty credentials and blocks remote traffic.
- Before running an npm script, inspect its full command and transitive scripts for remote access. Do not infer safety from a read-only label.
- `npm test`, `npm run test:d1-schema`, `npm run test:e2e`, builds and CI must block outbound Cloudflare/Google access and receive empty Cloudflare/Google credentials.
- Direct `wrangler`/`npx wrangler` commands bypass repository approval wrappers. Do not use direct Wrangler commands for remote operations; empty environment variables do not replace isolation from cached Wrangler authentication.
- Remote operator commands fail closed and require both `--approve-remote-cloudflare` and `RELAI_REMOTE_CLOUDFLARE_APPROVAL=I_UNDERSTAND_REMOTE_CLOUDFLARE_COSTS_AND_IMPACT`. These safeguards do not themselves authorize an operation: Codex must also have separate explicit Product Owner authorization for that specific remote action. Never set the opt-in during routine development.
- The staging schema verifier is metadata-only, bounded, and operator-only. Do not add application-table counts, `PRAGMA foreign_key_check`, or unbounded result queries to it.
- Historical Cloudflare Dashboard analytics may be reviewed only with separate authorization. Do not run live SQL to attribute a quota incident.
- Staging and production operations require separate, environment-specific Product Owner authorizations. A staging approval never authorizes production, or vice versa; authorize each remote action separately.
- Do not apply migrations, deploy, access remote resources, or merge as part of P0 incident analysis or safety hardening.

### Scoped staging delivery policy (Issue #108)

This repository change does not activate deployment or authorize a remote action.
Only after separate Product Owner activation, Cloudflare Workers Builds may hold
standing authorization to publish reviewed `develop` merge commits to the existing
`relai-prototype-staging` Worker and perform at most six GET requests to its
`/relaiapp/api/v1/health` route. This narrow exception requires the protected
GitHub repository/branch connection (with the temporary #110 exception below),
previews disabled, dedicated least-privilege Builds token custody, and
`staging-release.json` enabled with the PO-confirmed
complete migration digest. See `docs/develop-deployment.md` before activation.

`WORKERS_CI` variables and build receipts detect mistakes; they do not authenticate
Builds or prove token scope. Never supply Builds credentials to local Codex, PR CI
or arbitrary workflows. No standing authorization covers those actors, Production,
D1 SQL/migrations/schema reads, Queue/R2 data or resource operations, or other API
paths. Attaching the existing reviewed staging bindings during Worker publication
is the only resource-binding change in scope. Manual operator scripts retain
both opt-ins and separate per-action PO authorization. Never store the generic
`RELAI_REMOTE_CLOUDFLARE_APPROVAL` in Builds.

New/changed migrations hold automatic delivery until the PO separately authorizes
any remote migration, confirms staging readiness and approves the new full digest.
A matching digest records human confirmation; it does not query or prove live schema.
Production remains manual. Do not enable, deploy, merge or edit the Dashboard as
part of implementing #108.

Issue #110 temporary exception: PO has deferred GitHub `develop` Branch Protection
while PO is the only user with push access. Until protection is enabled, only PO
may merge, after human PR review and passing `Repository quality checks` and
`Playwright E2E` checks. Direct pushes and review/check bypass remain prohibited
by policy, but are not technically prevented: unreviewed or failing commits could
reach Builds. Branch obscurity is not a control, and a `develop` SHA does not prove
PR review. Follow up by requiring PRs, human approval and both checks, and blocking
direct pushes/bypass with Branch Protection. This exception does not activate CD,
weaken `main`/Production protections, Cloudflare's `develop`-only branch control,
disabled previews, token custody or any remote-resource restriction.

### Database Migrations

- Use repository-root `migrations/` as the schema source of truth.
- Apply every new migration first to isolated local D1 and validate its schema and data effects before any remote operation.
- Any migration that copies or rebuilds an existing table requires a written scan-risk assessment covering affected tables, expected row volume, access plan, indexes, and growth behavior.
- Codex must never apply remote migrations automatically. Staging and production migration operations require separate, explicit, narrowly scoped Product Owner authorization.
- Keep remote verification metadata-only and bounded; a full-table scan requires separate explicit approval for that verification.
- Keep migrations append-only.
- Never rewrite an already applied migration.
- Preserve existing user data and ownership relationships.
- Validate schema and data compatibility when migrations affect existing records.
- Keep staging and production migrations separate.
- Ordinary CI must never apply migrations to any remote database. Never automatically apply production migrations through CI or development deployment.

Database safety takes priority over implementation speed.

---
