# ISIMA SBHub

## 1. Project Overview

ISIMA SBHub is the internal operations and archive platform for the IEEE ISIMA Student Branch. It provides role-based workspaces for officers, mandate-aware records, shared document archives, attendance management, and oversight tools in a single web application.

The platform is private by design. Officer access is limited to predefined position accounts, while public access is restricted to event attendance forms reached through event-specific QR codes.

## 2. Objectives

- Centralize branch records and officer workflows.
- Preserve institutional history across mandates.
- Enforce clear access boundaries between organizational units and officer roles.
- Provide secure, versioned document storage and handover archives.
- Reduce manual work in membership, attendance, reporting, scoring, and funding discovery.

## 3. Main Features

- **HR:** member rosters, CSV import and export, events, configurable QR attendance forms, attendance review, scoring, and rankings.
- **Secretary:** unit archives, meeting minutes, PDF generation, reports, correspondence, and handover documents.
- **Treasurer:** financial document archives, structured document generation, event references, and unit-specific funding files.
- **Shared Funding:** common document areas for each unit's Secretary and Treasurer.
- **Executive:** read-only oversight of branch operations, access to business archives, an Executive document archive, and IEEE Funding Radar.
- **Web Manager:** officer account administration, mandate management, technical status, audit history, and technical documentation.
- **Document Management:** private uploads, previews, downloads, search, version history, soft deletion, restoration, and mandate isolation.
- **IEEE Funding Radar:** official-source monitoring, opportunity extraction, duplicate prevention, daily crawl history, and an Executive directory.

## 4. Technology Stack

- Next.js 16 App Router
- React 19 and TypeScript
- Tailwind CSS 4 and shadcn/ui-style components
- Supabase Auth, PostgreSQL, Row Level Security, and Storage
- Zod validation
- Vercel hosting and Cron Jobs

## 5. System Architecture

ISIMA SBHub is a modular monolith. Routes and server endpoints live in `src/app`, business capabilities in `src/modules`, shared interface components in `src/components`, and cross-cutting infrastructure in `src/lib`.

Database changes are maintained as ordered SQL migrations under `supabase/migrations`. Supabase provides authentication, relational data, authorization policies, and private file storage. Next.js server actions and route handlers coordinate authenticated application workflows.

See [Architecture and Security](docs/architecture-and-security.md) for the module boundaries and access model.

## 6. Security

- Position-based officer identities with no public registration or password recovery flow.
- Secure cookie-based Supabase sessions and server-side authorization.
- PostgreSQL and Storage RLS enforcing role, unit, workspace, and mandate boundaries.
- Private document storage with immutable version history and short-lived access URLs.
- Server-only administrative, crawler, and public-attendance operations.
- Read-only archived mandates and Executive cross-workspace access.
- Protected internal routes excluded from search indexing.

Secrets belong only in trusted local environments or encrypted deployment settings. Never expose server keys through `NEXT_PUBLIC_` variables or commit local environment files.

## 7. Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- Access to the configured Supabase project

### Local setup

```bash
npm install
```

Copy `.env.example` to `.env.local` and provide the required values:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
CRON_SECRET=
ATTENDANCE_BASE_URL=http://localhost:3000
```

Start the development server:

```bash
npm run dev
```

Run the standard checks before opening a pull request or deployment:

```bash
npm run lint
npm run typecheck
npm run build
```

Additional verification and provisioning commands are documented in [Operations](docs/operations.md).

## 8. Deployment

The application is configured for Vercel, with functions hosted in `dub1` and a daily Funding Radar cron invocation at `0 6 * * *` UTC.

Before deployment:

1. Apply pending Supabase migrations in timestamp order.
2. Configure the environment variables from `.env.example` in Vercel.
3. Set `ATTENDANCE_BASE_URL` to the production HTTPS origin.
4. Confirm the document Storage bucket remains private.
5. Run lint, type checking, verification scripts, and a clean production build.

Detailed deployment, account provisioning, backup, recovery, and troubleshooting procedures are in [Operations](docs/operations.md).

## 9. Author

Developed by **Mohamed Amine Kabtni**.
