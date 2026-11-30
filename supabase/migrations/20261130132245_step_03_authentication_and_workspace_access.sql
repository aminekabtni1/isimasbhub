-- Step 03: authentication authorization and protected workspace access.
-- Remote migration version: 20261130132245.

-- Keep the automatic-RLS event trigger enabled, but prevent its SECURITY
-- DEFINER function from being invoked directly through the Data API.
revoke execute on function public.rls_auto_enable()
  from public, anon, authenticated, service_role;

-- The browser never needs write privileges on foundational records during this
-- step. Privileged provisioning uses a server-only secret key.
revoke all on table public.organizational_units from anon;
revoke all on table public.mandates from anon;
revoke all on table public.officer_accounts from anon;
revoke all on table public.workspaces from anon;

revoke insert, update, delete, truncate, references, trigger
  on table public.organizational_units from authenticated;
revoke insert, update, delete, truncate, references, trigger
  on table public.mandates from authenticated;
revoke insert, update, delete, truncate, references, trigger
  on table public.officer_accounts from authenticated;
revoke insert, update, delete, truncate, references, trigger
  on table public.workspaces from authenticated;

grant select on table public.organizational_units to authenticated;
grant select on table public.mandates to authenticated;
grant select on table public.officer_accounts to authenticated;
grant select on table public.workspaces to authenticated;

create policy "active officers can read their own account"
on public.officer_accounts
for select
to authenticated
using (
  id = (select auth.uid())
  and is_active
);

create policy "active officers can read organizational units"
on public.organizational_units
for select
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
  )
);

create policy "active officers can read mandates"
on public.mandates
for select
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
  )
);

create policy "officers can read authorized workspaces"
on public.workspaces
for select
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and (
        officer.role = 'ADMIN'
        or (
          officer.unit_id = workspaces.unit_id
          and (
            officer.role = workspaces.type
            or (
              officer.role = 'TREASURER'
              and workspaces.type = 'FUNDING'
            )
          )
        )
      )
  )
);
