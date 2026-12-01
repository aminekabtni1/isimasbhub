# ISIMA SBHub

Internal officer management and archiving platform for IEEE ISIMA Student Branch.

This repository currently contains the application, database, and authentication
foundations. It does not implement storage buckets, full dashboards, document
management, or business functionality.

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

Public attendance is accepted only by the validated server route and its narrowly
scoped database RPC. Anonymous users have no grants on `events`,
`attendance_submissions`, `attendance`, or member tables. The endpoint validates
the token, event status, payload size and fields, then applies an atomic
five-attempt-per-ten-minute limit per event, network and IEEE ID. Attendees sharing
one Wi-Fi network do not consume each other's allowance.

Optionally configure the public origin encoded in QR codes and copied links:

```dotenv
ATTENDANCE_BASE_URL=http://192.168.1.20:3000
```

Use the computer's LAN origin for phone testing and the final HTTPS origin for
deployment. Omit it to use the current request origin. Do not include `/attendance`
or an event token. Opening or closing attendance never changes the token or QR.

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
