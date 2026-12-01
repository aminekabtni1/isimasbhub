drop policy if exists "hr and executive can read events" on public.events;
drop policy if exists "treasurers read own unit events" on public.events;

create policy "authorized officers read events" on public.events
for select to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and (
        officer.role in ('HR','EXECUTIVE')
        or (officer.role = 'TREASURER' and officer.unit_id = events.unit_id)
      )
  )
);
