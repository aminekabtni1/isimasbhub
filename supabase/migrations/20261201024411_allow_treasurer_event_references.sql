-- Treasurers may resolve event labels for optional references in financial documents.
create policy "treasurers read own unit events" on public.events
for select to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'TREASURER'
      and officer.unit_id = events.unit_id
  )
);
