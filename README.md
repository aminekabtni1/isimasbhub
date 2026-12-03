# ISIMA SBHub

Internal officer management and archiving platform for IEEE ISIMA Student Branch.

This repository contains the production application through Step 14: protected
officer workspaces, HR operations, shared archives, Secretary and Treasurer
workflows, Executive oversight, and Web Manager administration.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS and shadcn/ui
- Supabase via `@supabase/supabase-js` and `@supabase/ssr`
- Modular monolithic architecture

## Local setup

1. Copy `.env.example` to `.env.local` and enter the project URL and publishable key.
2. Install dependencies with `npm install`.
3. Start the app with `npm run dev`.

## Verification

```bash
npm run verify:supabase
npm run lint
npm run typecheck
npm run build
```

## Architecture

- `src/app`: App Router entry points, layouts, and route composition.
- `src/components/ui`: reusable shadcn/ui primitives.
- `src/config`: validated application configuration.
- `src/lib`: framework and infrastructure integration helpers.
- `src/modules`: isolated future business capabilities with explicit public APIs.
- `scripts`: developer and CI verification utilities.

## IEEE Funding Radar — Step 01

The mandate-independent Funding Radar foundation is defined in
`supabase/migrations/20261202193741_funding_radar_source_registry.sql`.
It introduces `funding_sources` for verified official discovery endpoints and
`funding_opportunities` for individual application cycles. Opportunities support
unknown amounts and dates, recurring-program and cycle identifiers, stable
deduplication keys, official announcement/application URLs, verification dates,
unit eligibility, and lifecycle status.

The initial registry contains 17 official sources across IEEE MGA and Students,
Region 8 SAC, WIE, Young Professionals, Life Members, EPICS/IEEE Foundation,
Educational Activities/TryEngineering, Humanitarian Technologies, SIGHT, HKN,
ComSoc, Computer Society, SMC, and vTools eNotice. No funding-specific official
RSS feed could be verified during Step 01, so all initial entries are marked for
manual monitoring. This is deliberately conservative: future ingestion can
enable automated sources individually without changing its architecture.

Accessibility limitations include dynamically rendered opportunity directories,
member-facing or third-party application portals, cycle-specific application
links, e-mail-coordinated programs, and vTools announcements that are public only
as individual notices rather than through a verified funding-only feed. Each
source stores these limitations in `accessibility_notes`.

RLS denies anonymous access. Active Executive officers can read sources and all
opportunities. Active Web Manager (`ADMIN`) officers can maintain source
configuration but cannot read funding opportunities. Other officer roles are
denied. Automated opportunity upserts are exposed only through a private,
service-role operation. No opportunity records are seeded in Step 01.

## IEEE Funding Radar — Step 02

The crawler is implemented in `src/modules/funding-radar`. It uses a small,
adapter-oriented HTML/RSS pipeline with official-domain allowlisting, DNS-based
SSRF protection, robots.txt checks, redirect validation, response size and time
limits, bounded concurrency, retries, deterministic duplicate keys, and
conservative evidence-based extraction. Unknown values remain null. Crawl
failures update source health only; they never delete or close opportunities.

Run a read-only live verification before persistence:

```bash
npm run funding-radar:dry-run
```

Persistence is explicit and requires the server-only Supabase secret:

```bash
npm run funding-radar:run
```

Both commands are restricted to the configured ISIMA SBHub project. Per-source
adapter configuration, monitoring mode, check time, last success, and bounded
failure details are recorded in the source registry. Public and authenticated
clients cannot invoke ingestion; only the service role can execute the public
server wrappers, which delegate to private database functions. No scheduler,
user interface, or notification mechanism is included in this step.

## IEEE Funding Radar — Step 03 daily monitoring

Vercel invokes `GET /api/cron/funding-radar` with the Node.js runtime once per
day using `0 6 * * *` (06:00 UTC, approximately 07:00 Tunisia). On the Hobby
plan the invocation may occur anywhere in the surrounding hour. The existing
`dub1` region remains configured in `vercel.json`. The function has a 60-second
maximum duration and stops scheduling new source checks after a 45-second
internal budget, allowing a partial run to be finalized safely.

Production requires these Vercel environment variables:

- `NEXT_PUBLIC_SUPABASE_URL` for project `ohljecebybnsrxneaban`.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for browser/server public operations.
- `SUPABASE_SECRET_KEY` for server-only ingestion and the run ledger.
- `CRON_SECRET` for the Vercel bearer header. Never prefix either secret with
  `NEXT_PUBLIC_`.

Generate a strong cron secret locally without storing it in shell history:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Add the generated value to Vercel's Production environment and `.env.local` for
local testing. Do not commit either value. Test a running local application with:

```powershell
$headers = @{ Authorization = "Bearer $env:CRON_SECRET" }
Invoke-RestMethod -Uri http://localhost:3000/api/cron/funding-radar -Headers $headers
```

Missing configuration returns `503`; an absent or invalid bearer token returns
`401`; an overlapping execution returns `409`. Authorization is checked before
Supabase or any IEEE website is contacted.

Every execution is stored in `funding_crawl_runs`, including timing, trigger,
status, source counts, created/updated/duplicate opportunity counts, and bounded
sanitized errors. A database lease prevents overlap. Expired leases are marked
`interrupted` by the next invocation, so a terminated function cannot block the
crawler permanently. `success`, `partial`, `failed`, and `interrupted` runs can
be inspected by active Web Manager and Executive accounts; writes remain
service-role-only.

For troubleshooting, check the newest crawl run, then the affected source's
`last_check_status` and `last_check_error`. Missing opportunities after a
successful source snapshot are marked for manual verification rather than
deleted or automatically closed. Manual-only sources remain excluded. Local
read-only and persisted runs remain available through:

```bash
npm run funding-radar:dry-run
npm run funding-radar:run
```

## IEEE Funding Radar — Step 04 Executive interface

The Executive workspace links to a mandate-independent Funding Radar directory at
`/workspace/[workspaceId]/funding-radar`. Access requires an active `EXECUTIVE`
officer session and the assigned Executive workspace; other officers receive the
same protected-route rejection used throughout SBHub.

The page reads through the authenticated Supabase client and existing RLS policies.
It provides server-side search, unit and status filters, sorting, pagination,
opportunity evidence and official links, plus read-only crawler and source status.
Archived duplicate extractions are excluded by default and remain available through
the historical filters. No service-role credential is used by or exposed to the UI.

### Funding Radar production deployment

Set these encrypted Vercel environment variables before deploying:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://ohljecebybnsrxneaban.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
CRON_SECRET=<at-least-32-random-bytes>
ATTENDANCE_BASE_URL=https://isimasbhub.vercel.app
```

Generate `CRON_SECRET` locally with a cryptographically secure password manager or
`openssl rand -hex 32`, then store it only in Vercel's encrypted environment settings.
Never prefix it or `SUPABASE_SECRET_KEY` with `NEXT_PUBLIC_`. The repository's
`vercel.json` keeps the function in `dub1` and schedules
`/api/cron/funding-radar` at `0 6 * * *`, which is one daily invocation and is
compatible with the Vercel Hobby cron limit. The endpoint has a 60-second function
ceiling and the crawler stops starting work after a 45-second internal budget.

Before deployment:

1. Reconcile `supabase/migrations` with the hosted migration history.
2. Configure all variables above for Production and redeploy after any change.
3. Run `npm run funding-radar:run` once from a trusted environment and confirm the
   resulting row in `funding_crawl_runs` completed successfully.
4. Run `npm run verify:funding-radar`, `npm run verify:funding-cron`,
   `npm run verify:funding-timeout`, `npm run verify:authorization`,
   `npm run lint`, `npm run typecheck`, and `npm run build`.
5. Sign in as `sb_executive` and smoke-test search, unit/status filters, sorting,
   pagination, opportunity details and official HTTPS links at desktop and mobile
   widths. Confirm every other officer role is rejected by the direct route.

For a manual cron smoke test, send `Authorization: Bearer <CRON_SECRET>` to
`GET /api/cron/funding-radar`. Missing secrets return `503`; invalid or malformed
credentials return `401`. Do not place the secret in a URL, repository file, browser
bundle or screenshot. A successful request writes an execution row; `409` means a
valid crawler lease is already active. Expired leases are marked interrupted on the
next run, so an interrupted invocation cannot permanently block daily monitoring.

Vercel Cron runs only on production deployments, does not guarantee exact
minute timing on Hobby, and shares the platform's function duration and usage
limits. It is not a durable job queue; the database run ledger and idempotent
upserts provide recovery and observability within those constraints.

## Step 02 database foundation

The initial schema is versioned in
`supabase/migrations/20261130131226_step_02_foundational_database.sql` and has been
applied to Supabase project `ohljecebybnsrxneaban`.

| Table | Purpose | Initial records |
| --- | --- | ---: |
| `organizational_units` | SB, CS, CIS, RAS, and WIE units | 5 |
| `mandates` | Branch mandate periods | 1 |
| `officer_accounts` | Future Auth-linked officer identities | 0 |
| `workspaces` | Officer workspaces and shared funding areas | 18 |

Database invariants include constrained role, status, and workspace-type values;
indexed foreign keys; unique usernames and unit codes; one workspace of each type
per unit; and a partial unique index allowing at most one active mandate. The
`2026/2027` mandate intentionally has no exact start or end date.

RLS was enabled on every application table with no policies in Step 02, so `anon`
and `authenticated` access was denied by default until Step 03 introduced the
officer authorization policies below.

## Step 03 authentication and protected workspaces

Authentication uses Supabase password Auth with secure SSR cookies. Officers sign
in with a position username; the server maps that username to a fixed internal
email identity under `officers.isima-sbhub.internal`. There are no public signup
or password-recovery screens or actions.

The approved usernames are:

```text
admin
sb_executive
sb_hr
sb_secretary
cs_secretary
cis_secretary
ras_secretary
wie_secretary
sb_treasurer
cs_treasurer
cis_treasurer
ras_treasurer
wie_treasurer
```

The hosted Supabase Auth project has new-user signup and anonymous sign-in
disabled. Officer identities are created only through the server-side admin API
with controlled `app_metadata`; the provisioning script verifies that Supabase
returns the fixed email, username, role, and unit mapping. Application
authorization additionally requires a matching, active `officer_accounts` record.

The corrective migration
`supabase/migrations/20261130135133_step_03_fix_admin_provisioning.sql` removes the
incompatible `auth.users` `BEFORE INSERT` trigger. Public registration remains
blocked by Supabase's native hosted Auth configuration rather than a database
trigger that also intercepted trusted admin provisioning.

Access rules are enforced twice: by the server-side authorization layer and by
Postgres RLS. HR can read only its HR workspace. Secretaries and treasurers can
read their own unit's matching officer workspace and Funding area. The Executive
can read its own workspace plus every non-Admin officer workspace and Funding
area. The Web Manager Admin can read only the Admin workspace. All workspace
access remains read-only, and client roles have no insert, update, or delete
privileges on the foundational tables.

### Provision the first Web Manager account

The provisioning command is interactive and must be run locally in a trusted
terminal:

```bash
npm run provision:admin
```

Have the project's server-side Supabase secret key ready. The script requests the
key and a new password using hidden terminal input; neither value is echoed,
logged, accepted as a command-line argument, or written to disk. The password must
contain at least 12 characters.

The script uses `auth.admin.createUser()` to create exactly one confirmed Auth
user for the internal identity `admin@officers.isima-sbhub.internal`, validates
the returned server-controlled metadata, then creates and validates the matching
active `ADMIN` officer account for SB. If identity or database validation fails,
it removes the newly created records to avoid an orphaned identity. The other
twelve accounts remain unprovisioned.

After provisioning, open `/login` and sign in with username `admin` and the chosen
password. Successful login redirects to the protected Web Manager workspace.

## Step 04 shared workspace interface

Protected workspaces share a responsive monochrome shell with a compact horizontal
workspace navigation, real mandate selector, officer account menu, and logout.
The interface uses reusable glass cards, tables, form fields, dialogs, document
folder cards, empty states, and access indicators. Executive cross-workspace views
are visibly marked read-only, and archived mandates are identified in the mandate
selector.

Workspace navigation is populated from the officer's existing authorized
Supabase workspace query, so HR, Secretary, Treasurer, Executive, and Web Manager
views inherit the server authorization and RLS rules established in Step 03. No
document categories, fictional records, or business operations are introduced in
this step.

## Step 05 HR member management

Member identities are stored once in `members` and registered per mandate through
`mandate_members`. IEEE IDs remain text, including leading zeros. Database unique
constraints prevent duplicate IEEE identities and repeat registration in the same
mandate. Both tables use RLS: active HR officers can manage records for the active
mandate, Executive officers can consult them, and every other role has no access.
Archived mandate rosters are read-only.

The HR workspace provides manual add/edit, name or IEEE ID search, CSV preview and
import, and CSV export. The exact import header is `full_name,ieee_id`; malformed
rows, duplicates within the file, conflicting identities, and members already in
the selected roster are identified before import. No fictional member data is
seeded.

### Provision the SB HR testing account

Run this only from a trusted interactive terminal:

```bash
npm run provision:sb-hr
```

The command requests this project's `sb_secret_...` API key (recommended) or its
legacy `service_role` JWT and verifies it before requesting a new password. Find
the server key under Supabase **Settings → API Keys**; the publishable key,
database password, and personal access tokens are not valid here. Inputs are
hidden and never echoed, logged, passed on the command line, or written to disk.
It creates the fixed internal identity
`sb_hr@officers.isima-sbhub.internal`, validates its controlled Auth metadata, and
then validates the active `sb_hr` officer mapping. It does not create the account
unless you run the command yourself.

## Step 06 HR events and attendance

HR can create mandate-scoped events with a date, organizing unit, and stored
attendance point value (default `5`). Each event receives one database-generated
256-bit static token used for its QR code and attendance link. HR can open or
close attendance, display or download the SVG QR code, copy the link, add manual
records, import `full_name,ieee_id` CSV files, review uncertain submissions, and
export confirmed attendance. Executive access is read-only; every other officer
role is denied. Archived-mandate events remain read-only.

Public attendance is accepted only by the validated Next.js server route. That
route derives a keyed, non-reversible rate-limit fingerprint from the event and
normalized IEEE ID, then invokes the RPC with the server-only Supabase secret.
Direct RPC execution is revoked from `anon` and `authenticated`; only
`service_role` may execute it. Anonymous users have no grants on `events`,
`attendance_submissions`, `attendance`, or member tables. The endpoint validates
the token, event status, payload size and fields, then applies an atomic
five-attempt-per-ten-minute limit per event and IEEE ID. Attendees sharing one
Wi-Fi network do not consume each other's allowance, and spoofed forwarding
headers cannot create new rate-limit buckets.

Optionally configure the public origin encoded in QR codes and copied links:

```dotenv
ATTENDANCE_BASE_URL=https://isimasbhub.vercel.app
```

Use the computer's LAN origin only for local phone testing. Production must use
`https://isimasbhub.vercel.app`. Do not include `/attendance` or an event token.
Opening or closing attendance never changes the token or QR.

Matching normalizes case, whitespace, punctuation, and diacritics, then compares
names and IEEE IDs with normalized edit-distance similarity. Exact IDs with at
least 85% name similarity confirm automatically. Similar or conflicting records
remain pending, and unknown identities remain unmatched. Original submitted
values are immutable through officer table permissions; the workflow never
creates members or rewrites a submitted IEEE ID. Confirmed attendance has a
database uniqueness constraint per event and member, so importing the same CSV
again cannot duplicate attendance.

## Step 11 shared Event Funding

Each organizational unit has one Funding workspace shared by its Secretary and
Treasurer. The active mandate contains a default `Funding Files` category, and
either officer can create event-specific folders with an optional link to an HR
event in the same unit and mandate. Documents use the existing private Storage
bucket, immutable version rows, soft deletion and restoration; both roles see the
same document records and object paths.

Funding archives show uploader attribution, creation and modification dates, and
complete version history. Executive access is read-only, archived mandates are
immutable, and RLS prevents cross-unit access. Treasurer accounts can be created
individually from a trusted terminal with `npm run provision:<unit>-treasurer`,
where `<unit>` is `sb`, `cs`, `cis`, `ras`, or `wie`.

## Step 12 Executive workspace

The shared Chair and Vice Chair account opens a centralized, grouped overview of
all 17 non-admin workspaces. It links to the existing HR member, event,
attendance, scoring and ranking views; all five Secretary and Treasurer modules;
all five shared Event Funding archives; and the Executive archive. Cross-officer
records are read-only, while authorized CSV exports, document search, previews
and downloads remain available.

The Executive workspace has `Executive documents`, `Official correspondence`,
`Handover`, and `Other documents` categories. During the active mandate, the
Executive account may manage documents only in this workspace. Database and
Storage RLS deny writes elsewhere and keep archived mandates immutable. The Web
Manager workspace is excluded from Executive queries and navigation.

Provision the shared account only from a trusted interactive terminal:

```bash
npm run provision:sb-executive
```

The command uses hidden password input and validates the fixed
`sb_executive@officers.isima-sbhub.internal` Auth identity, EXECUTIVE role, SB
unit, and shared Executive workspace. It does not run automatically.

## Step 13 Web Manager administration

The Web Manager workspace lists the 13 fixed officer identities and supports
controlled provisioning, password reset, activation, deactivation and session
invalidation. These actions run only on the server after validating the active
`admin` officer. Passwords are submitted directly to Supabase Auth and are never
stored, returned, displayed or written to the administration audit history. The
Web Manager cannot deactivate its own account.

The deployed application requires a server-only project secret for Auth Admin and
Storage health operations:

```dotenv
SUPABASE_SECRET_KEY=sb_secret_...
```

Configure it in the deployment platform's encrypted environment settings. Never
prefix it with `NEXT_PUBLIC_`, commit it, expose it to client components or print
it in logs. Local interactive provisioning scripts continue accepting the same
key through hidden terminal input.

Mandate initialization requires an explicit `INITIALIZE` confirmation. One
database transaction archives the current mandate, creates the new active
mandate, initializes default categories for all 18 workspaces, creates the three
default HR scoring rules and writes an audit entry. It does not copy members,
registrations, events, attendance, scores, documents or event-funding folders.
Archived mandates remain available under the mandate selector and immutable.

### Backup, recovery and handover

- Use Supabase managed database backups or a verified `supabase db dump`. Keep
  encrypted exports outside this repository and test restores in an isolated
  Supabase project before any production recovery.
- Back up the private `documents` bucket through authenticated Storage APIs.
  Preserve complete object paths because `document_versions.storage_path`
  references them directly.
- Restore the database and stored objects into an isolated environment first,
  reconcile migration history, verify RLS and document downloads, then rotate
  server secrets before production cutover.
- Store deployment configuration, recovery procedures, migration notes and
  restoration evidence in the Web Manager `Handover` or `Technical
  documentation` archive. Never archive actual secret values.
- Before deployment, configure the public Supabase URL/key, the server-only
  secret key and optional attendance base URL; run lint, type checks,
  authorization tests and the production build.

## Step 14 production handover

### Required production environment

Configure these values in Vercel for Production (and Preview only when intended):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://ohljecebybnsrxneaban.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
ATTENDANCE_BASE_URL=https://isimasbhub.vercel.app
```

The publishable and secret keys must both belong to project
`ohljecebybnsrxneaban`. Keep `SUPABASE_SECRET_KEY` server-only; never add a
`NEXT_PUBLIC_` prefix. Local `.env*` files are ignored except `.env.example`.
After changing a Vercel environment variable, redeploy so server functions receive
the new value.

### Release procedure

1. Compare `supabase/migrations` with the hosted migration list and apply every
   pending migration in timestamp order.
2. Confirm the `documents` bucket remains private and retains its file-size and
   MIME restrictions.
3. Configure the four production variables above, then deploy the application.
4. Run `npm run verify:supabase`, all `verify:*` scripts, `npm run lint`,
   `npm run typecheck`, `npm audit --omit=dev`, and `npm run build`.
5. Smoke-test login/logout with each provisioned role, one public attendance
   submission, one authorized private document preview, and direct-URL denials.
   Delete only isolated test records through their supported workflows.

### Password and key rotation

- Reset an officer password from Web Manager administration. The operation also
  invalidates existing sessions; communicate the new password out of band and
  never place it in chat, logs, documents, or command arguments.
- Rotate `SUPABASE_SECRET_KEY` in Supabase, update Vercel and trusted local
  environments, redeploy, verify administration and attendance submission, then
  revoke the previous key.
- If a publishable key is rotated, update Vercel and redeploy clients before
  revoking the previous key.

### Mandate transition

Back up both the database and private Storage objects, verify the backups, then
use the Web Manager confirmation flow. A transition archives the current mandate
and initializes categories and scoring rules atomically; it deliberately does not
copy operational records. Never test a transition against production. Validate it
in an isolated project or a rollback-only database transaction first.

### Recovery and troubleshooting

- Restore database and Storage backups into an isolated project first. Preserve
  Storage object paths, reconcile migrations, verify RLS, then cut over and rotate
  secrets.
- `permission denied for function submit_public_attendance` from a public client
  is expected. Public forms must POST to `/api/attendance/[token]`; check the
  server-only secret and deployment logs if that endpoint returns 503.
- A broken QR destination usually means `ATTENDANCE_BASE_URL` is wrong or the
  deployment was not rebuilt after changing it.
- A private document 403/404 should be investigated through the officer's active
  status, workspace/unit mapping, mandate status, metadata version status, and
  Storage RLS. Do not make the bucket public as a workaround.
- If provisioning reports an invalid API key, use this project's `sb_secret_`
  key—not the publishable key, database password, or personal access token.
- Internal `/workspace` pages send `noindex` metadata and are disallowed in
  `robots.txt`; authorization remains the security boundary.
