-- Add recoverable event deletion while preserving attendance history.

alter table public.events
  add column deleted_at timestamptz,
  add column deleted_by uuid references auth.users(id) on delete restrict,
  add constraint events_deletion_consistency check (
    (deleted_at is null and deleted_by is null)
    or (deleted_at is not null and deleted_by is not null)
  );

create index events_deleted_at_idx
  on public.events (mandate_id, deleted_at desc)
  where deleted_at is not null;

drop policy "hr can update active mandate events" on public.events;

create policy "hr can update active non-deleted mandate events"
on public.events
for update
to authenticated
using (
  deleted_at is null
  and exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
  and exists (
    select 1
    from public.mandates as mandate
    where mandate.id = events.mandate_id
      and mandate.status = 'active'
  )
)
with check (
  deleted_at is null
  and exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
  and exists (
    select 1
    from public.mandates as mandate
    where mandate.id = events.mandate_id
      and mandate.status = 'active'
  )
);

create function public.delete_attendance_event(event_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  v_event_id uuid := event_id;
  v_actor_id uuid := auth.uid();
  v_event record;
begin
  if v_actor_id is null or not exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = v_actor_id
      and officer.is_active
      and officer.role = 'HR'
  ) then
    raise exception using errcode = '42501', message = 'event_deletion_requires_active_hr';
  end if;

  select event.id, event.deleted_at, mandate.status as mandate_status
  into v_event
  from public.events as event
  join public.mandates as mandate on mandate.id = event.mandate_id
  where event.id = v_event_id
  for update of event;

  if v_event.id is null then
    raise exception using errcode = 'P0001', message = 'event_not_found';
  end if;

  if v_event.mandate_status <> 'active' then
    raise exception using errcode = '42501', message = 'archived_mandate_events_are_read_only';
  end if;

  if v_event.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'event_already_deleted';
  end if;

  if exists (
    select 1 from public.attendance_submissions as submission
    where submission.event_id = v_event_id
  ) or exists (
    select 1 from public.attendance as confirmed
    where confirmed.event_id = v_event_id
  ) then
    update public.events
    set
      attendance_open = false,
      deleted_at = now(),
      deleted_by = v_actor_id
    where id = v_event_id;

    return 'soft_deleted';
  end if;

  delete from public.events where id = v_event_id;
  return 'permanently_deleted';
end;
$$;

create function public.restore_attendance_event(event_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  v_event_id uuid := event_id;
  v_actor_id uuid := auth.uid();
  v_event record;
begin
  if v_actor_id is null or not exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = v_actor_id
      and officer.is_active
      and officer.role = 'HR'
  ) then
    raise exception using errcode = '42501', message = 'event_restoration_requires_active_hr';
  end if;

  select event.id, event.deleted_at, mandate.status as mandate_status
  into v_event
  from public.events as event
  join public.mandates as mandate on mandate.id = event.mandate_id
  where event.id = v_event_id
  for update of event;

  if v_event.id is null then
    raise exception using errcode = 'P0001', message = 'event_not_found';
  end if;

  if v_event.mandate_status <> 'active' then
    raise exception using errcode = '42501', message = 'archived_mandate_events_are_read_only';
  end if;

  if v_event.deleted_at is null then
    raise exception using errcode = 'P0001', message = 'event_is_not_deleted';
  end if;

  update public.events
  set
    attendance_open = false,
    deleted_at = null,
    deleted_by = null
  where id = v_event_id;

  return 'restored';
end;
$$;

revoke all on function public.delete_attendance_event(uuid)
  from public, anon, service_role;
revoke all on function public.restore_attendance_event(uuid)
  from public, anon, service_role;
grant execute on function public.delete_attendance_event(uuid) to authenticated;
grant execute on function public.restore_attendance_event(uuid) to authenticated;

create or replace function public.get_public_attendance_event(event_token text)
returns table (
  name text,
  event_date date,
  attendance_open boolean,
  unit_code text,
  mandate_status text
)
language sql
security definer
set search_path = ''
as $$
  select
    event.name,
    event.event_date,
    event.attendance_open,
    unit.code,
    mandate.status
  from public.events as event
  join public.organizational_units as unit on unit.id = event.unit_id
  join public.mandates as mandate on mandate.id = event.mandate_id
  where event.public_token = event_token
    and event.deleted_at is null
    and event_token ~ '^[0-9a-f]{64}$'
  limit 1;
$$;

alter function public.submit_public_attendance(text, text, text, text)
  set schema private;
alter function private.submit_public_attendance(text, text, text, text)
  rename to submit_public_attendance_internal;

revoke all on function private.submit_public_attendance_internal(text, text, text, text)
  from public, anon, authenticated, service_role;

create function public.submit_public_attendance(
  event_token text,
  full_name text,
  ieee_id text,
  request_fingerprint text
)
returns table (
  submission_id uuid,
  match_status text,
  attendance_created boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  v_event_token text := event_token;
  v_full_name text := full_name;
  v_ieee_id text := ieee_id;
  v_request_fingerprint text := request_fingerprint;
begin
  if not exists (
    select 1
    from public.events as event
    where event.public_token = v_event_token
      and event.deleted_at is null
  ) then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_link';
  end if;

  return query
  select *
  from private.submit_public_attendance_internal(
    v_event_token,
    v_full_name,
    v_ieee_id,
    v_request_fingerprint
  );
end;
$$;

revoke all on function public.submit_public_attendance(text, text, text, text)
  from public, authenticated, service_role;
grant execute on function public.submit_public_attendance(text, text, text, text)
  to anon;
