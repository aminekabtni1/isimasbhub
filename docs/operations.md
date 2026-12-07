# Operations

## Environment variables

Use `.env.example` as the authoritative variable list.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase publishable client key |
| `SUPABASE_SECRET_KEY` | Server only | Administrative, attendance, and crawler operations |
| `CRON_SECRET` | Server only | Vercel Funding Radar cron authentication |
| `ATTENDANCE_BASE_URL` | Server | Public origin encoded in attendance QR codes |

Configure secrets only in `.env.local` for trusted local work and in encrypted Vercel environment settings for deployment.

## Database migrations

Migrations are stored under `supabase/migrations` and must be applied in timestamp order. Before deployment, reconcile the local files with the hosted Supabase migration history and investigate any mismatch before applying changes.

Never test mandate transitions or destructive recovery procedures against production data. Use an isolated project or rollback-only transaction.

## Officer provisioning

Provisioning commands are interactive and request privileged credentials and the officer password without echoing them. Run them only from a trusted terminal with `.env.local` configured.

Available commands follow the fixed position identities:

```bash
npm run provision:admin
npm run provision:sb-hr
npm run provision:sb-executive
npm run provision:sb-secretary
npm run provision:cs-secretary
npm run provision:cis-secretary
npm run provision:ras-secretary
npm run provision:wie-secretary
npm run provision:sb-treasurer
npm run provision:cs-treasurer
npm run provision:cis-treasurer
npm run provision:ras-treasurer
npm run provision:wie-treasurer
```

Do not provide passwords as command-line arguments or store them in repository files.

## Verification

Run the standard application checks:

```bash
npm run lint
npm run typecheck
npm run build
```

Use the targeted verification commands when changing their related areas:

```bash
npm run verify:supabase
npm run verify:authorization
npm run verify:admin-identities
npm run verify:member-csv
npm run verify:attendance
npm run verify:funding-radar
npm run verify:funding-cron
npm run verify:funding-timeout
```

Funding Radar can be checked without persistence before an explicit ingestion run:

```bash
npm run funding-radar:dry-run
npm run funding-radar:run
```

## Vercel deployment

The repository's `vercel.json` configures the `dub1` region and calls `/api/cron/funding-radar` daily at `0 6 * * *` UTC. Vercel sends `CRON_SECRET` in the bearer authorization header.

Deployment checklist:

1. Reconcile and apply database migrations.
2. Configure all required Production environment variables.
3. Set `ATTENDANCE_BASE_URL` to the deployed HTTPS origin.
4. Verify that the `documents` Storage bucket is private.
5. Run the verification suite and production build.
6. Deploy, then smoke-test login, role boundaries, attendance submission, document access, and the Funding Radar cron endpoint.

## Password and key rotation

Reset officer passwords through Web Manager administration. Password changes invalidate prior sessions through the supported administrative flow. Communicate replacement passwords out of band.

When rotating a Supabase server key:

1. Create or select the replacement key in Supabase.
2. Update trusted local environments and Vercel.
3. Redeploy the application.
4. Verify administration, attendance submission, document access, and crawler execution.
5. Revoke the previous key.

## Backup and recovery

Back up both PostgreSQL and the private `documents` Storage bucket. Preserve Storage object paths because document-version metadata references them directly.

Restore into an isolated Supabase project first. Reconcile migrations, verify RLS and document downloads, run authorization tests, and rotate server secrets before any production cutover.

## Mandate transitions

Back up the database and Storage before initializing a mandate. The Web Manager transition archives the current mandate and initializes the next mandate's categories and scoring rules. It does not copy operational records into the new mandate.

## Troubleshooting

- **Provisioning reports an invalid key:** use the configured project's server secret, not a publishable key, database password, or personal access token.
- **Attendance endpoint returns a configuration error:** verify the server secret and `ATTENDANCE_BASE_URL`, then redeploy after environment changes.
- **QR code points to the wrong host:** set `ATTENDANCE_BASE_URL` to the complete public origin without an attendance path or token.
- **Document preview returns 403 or 404:** check the officer's active status, workspace access, mandate status, document metadata, version status, and Storage policy. Do not make the bucket public.
- **Funding Radar cron returns 401 or 503:** verify the bearer secret and required server environment variables. A 409 response indicates an active crawler lease.
