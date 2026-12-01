-- Step 11: shared event-funding folders and immutable uploader attribution.

alter table public.document_categories
  add column is_event_funding boolean not null default false,
  add column funding_event_id uuid references public.events(id) on delete restrict,
  add column funding_event_name text;

alter table public.document_categories
  add constraint document_categories_funding_consistency check (
    (is_event_funding and funding_event_name is not null and funding_event_name = btrim(funding_event_name) and funding_event_name <> '')
    or (not is_event_funding and funding_event_id is null and funding_event_name is null)
  );

create index document_categories_funding_event_idx
  on public.document_categories(funding_event_id)
  where funding_event_id is not null;

create or replace function private.validate_event_funding_category()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_workspace public.workspaces%rowtype;
begin
  if not new.is_event_funding then
    return new;
  end if;

  select * into target_workspace
  from public.workspaces
  where id = new.workspace_id;

  if target_workspace.type <> 'FUNDING' then
    raise exception 'Event funding folders require a Funding workspace' using errcode = '23514';
  end if;

  if new.funding_event_id is not null and not exists (
    select 1 from public.events event
    where event.id = new.funding_event_id
      and event.mandate_id = new.mandate_id
      and event.unit_id = target_workspace.unit_id
  ) then
    raise exception 'Referenced event must belong to the same mandate and organizational unit' using errcode = '23514';
  end if;

  return new;
end
$$;

create trigger validate_event_funding_category
before insert or update of mandate_id, workspace_id, is_event_funding, funding_event_id, funding_event_name
on public.document_categories
for each row execute function private.validate_event_funding_category();

alter table public.document_versions add column uploaded_by_username text;

update public.document_versions version
set uploaded_by_username = officer.username
from public.officer_accounts officer
where officer.id = version.uploaded_by;

alter table public.document_versions
  alter column uploaded_by_username set not null;

create or replace function private.set_document_version_uploader()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select officer.username into new.uploaded_by_username
  from public.officer_accounts officer
  where officer.id = new.uploaded_by and officer.is_active;

  if new.uploaded_by_username is null then
    raise exception 'Document uploader must be an active officer' using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function private.set_document_version_uploader() from public, anon, authenticated;

create trigger set_document_version_uploader
before insert on public.document_versions
for each row execute function private.set_document_version_uploader();

create or replace function private.enforce_document_version_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'pending' then
    raise exception 'Finalized document versions are immutable' using errcode = '42501';
  end if;

  if new.document_id <> old.document_id
    or new.version_number <> old.version_number
    or new.storage_path <> old.storage_path
    or new.original_filename <> old.original_filename
    or new.mime_type <> old.mime_type
    or new.size_bytes <> old.size_bytes
    or new.uploaded_by <> old.uploaded_by
    or new.uploaded_by_username <> old.uploaded_by_username
    or new.created_at <> old.created_at then
    raise exception 'Document version metadata is immutable' using errcode = '42501';
  end if;

  if new.status not in ('ready', 'failed') then
    raise exception 'Pending versions may only be finalized as ready or failed' using errcode = '23514';
  end if;
  return new;
end
$$;

insert into public.document_categories(mandate_id, workspace_id, name, is_handover)
select mandate.id, workspace.id, 'Funding Files', false
from public.mandates mandate
cross join public.workspaces workspace
where mandate.status = 'active' and workspace.type = 'FUNDING'
on conflict do nothing;

drop policy if exists "authorized officers read events" on public.events;
create policy "authorized officers read events" on public.events
for select to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and (
        officer.role in ('HR','EXECUTIVE')
        or (officer.role in ('SECRETARY','TREASURER') and officer.unit_id = events.unit_id)
      )
  )
);
