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
