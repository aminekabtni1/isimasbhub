-- Step 03 correction: align workspace RLS with the officer access matrix.
-- Remote migration version: 20261130141150.

drop policy if exists "officers can read authorized workspaces"
on public.workspaces;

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
        (
          officer.role = 'HR'
          and officer.unit_id = workspaces.unit_id
          and workspaces.type = 'HR'
        )
        or (
          officer.role = 'SECRETARY'
          and officer.unit_id = workspaces.unit_id
          and workspaces.type in ('SECRETARY', 'FUNDING')
        )
        or (
          officer.role = 'TREASURER'
          and officer.unit_id = workspaces.unit_id
          and workspaces.type in ('TREASURER', 'FUNDING')
        )
        or (
          officer.role = 'EXECUTIVE'
          and workspaces.type <> 'ADMIN'
        )
        or (
          officer.role = 'ADMIN'
          and officer.unit_id = workspaces.unit_id
          and workspaces.type = 'ADMIN'
        )
      )
  )
);
