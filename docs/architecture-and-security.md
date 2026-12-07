# Architecture and Security

## Application structure

ISIMA SBHub uses a modular monolithic architecture:

- `src/app` contains App Router pages, layouts, server endpoints, and route composition.
- `src/modules` contains the Admin, Documents, Executive, Funding Radar, HR, Secretary, and Treasurer capabilities.
- `src/components` contains reusable interface and workspace components.
- `src/lib` contains authentication, Supabase integration, authorization, and shared utilities.
- `src/config` contains validated application configuration.
- `supabase/migrations` contains the version-controlled PostgreSQL and Storage schema.
- `scripts` contains local provisioning and verification commands.

Server Components load protected data through authenticated Supabase clients. Server actions and route handlers validate inputs and authorization before mutations. Browser components are limited to interactive presentation and approved client-side operations.

## Workspace access model

| Role | Workspace access |
| --- | --- |
| HR | Own HR workspace |
| Secretary | Own unit's Secretary and Funding workspaces |
| Treasurer | Own unit's Treasurer and Funding workspaces |
| Executive | All non-admin workspaces, with writes limited to the Executive workspace |
| Admin | Web Manager workspace only |

Archived mandates are read-only. Executive access to other officers' records is read-only. Admin has no application access to HR, Secretary, Treasurer, Executive, or Funding business data.

## Authentication and authorization

Officers authenticate with predefined position usernames mapped to controlled internal Supabase Auth identities. Public signup and password recovery are not exposed by the application. Each authenticated identity must have a matching active officer record.

Authorization is enforced at multiple layers:

1. Server-side route and action checks validate the authenticated officer, role, unit, workspace, and mandate.
2. PostgreSQL RLS restricts table reads and writes.
3. Supabase Storage policies protect private document objects.
4. Privileged operations require server-only credentials and purpose-specific validation.

Hiding interface controls is not treated as an authorization boundary.

## Documents and Storage

The `documents` Storage bucket is private. Document metadata, versions, and object paths are tied to a mandate and workspace. Replacing a file creates a new immutable version rather than overwriting a finalized object.

Uploads are limited to 25 MiB and an approved set of common document, image, text, and office formats. Preview and download access is granted only after the associated workspace authorization succeeds.

## Public attendance

Event QR codes point to event-specific public forms. The public endpoint validates the event token and form configuration, derives rate-limit information on the server, and invokes restricted attendance processing with server-only credentials. Anonymous clients cannot query protected attendance or member tables directly.

## Funding Radar

The crawler accepts only registered official sources, validates destinations against approved domains, checks `robots.txt`, blocks private-network targets, and applies bounded retries, concurrency, response sizes, and execution time. Ingestion and cron execution use server-only credentials. Executive access to discovered opportunities remains read-only.

## Secret handling

- Keep `.env.local` and other local environment files outside version control.
- Never prefix `SUPABASE_SECRET_KEY` or `CRON_SECRET` with `NEXT_PUBLIC_`.
- Never place secrets in URLs, command arguments, screenshots, logs, or archived documents.
- Rotate affected credentials after suspected exposure and redeploy the application.
