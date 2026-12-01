-- Step 09: Secretary archives and authored meeting minutes (PVs).

insert into public.document_categories (mandate_id, workspace_id, name, is_handover)
select mandate.id, workspace.id, category.name, category.name = 'Handover'
from public.mandates mandate
cross join public.workspaces workspace
cross join (values
  ('Meeting PVs'),
  ('Annual reports'),
  ('Monthly reports'),
  ('Event reports'),
  ('Official correspondence'),
  ('Templates'),
  ('Handover'),
  ('Other documents')
) as category(name)
where workspace.type = 'SECRETARY'
on conflict do nothing;

create table public.meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  mandate_id uuid not null references public.mandates(id) on delete restrict,
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  document_id uuid unique references public.documents(id) on delete restrict,
  title text not null default '',
  meeting_date date,
  location text not null default '',
  participants text not null default '',
  agenda text not null default '',
  discussion text not null default '',
  decisions text not null default '',
  action_items text not null default '',
  status text not null default 'draft' check (status in ('draft','finalized')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finalized_at timestamptz,
  constraint meeting_minutes_title_length check (char_length(title) <= 200),
  constraint meeting_minutes_location_length check (char_length(location) <= 300),
  constraint meeting_minutes_status_consistency check (
    (status='draft' and document_id is null and finalized_at is null)
    or (status='finalized' and document_id is not null and finalized_at is not null)
  )
);

create index meeting_minutes_workspace_mandate_idx on public.meeting_minutes(workspace_id, mandate_id, status, meeting_date desc);
create index meeting_minutes_mandate_id_idx on public.meeting_minutes(mandate_id);
create index meeting_minutes_created_by_idx on public.meeting_minutes(created_by);
create index meeting_minutes_updated_by_idx on public.meeting_minutes(updated_by);

create function private.enforce_meeting_minutes_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = 'finalized' and new is distinct from old then
    raise exception 'Finalized meeting PVs are immutable' using errcode = '42501';
  end if;

  if new.status = 'finalized' then
    if btrim(new.title) = '' or new.meeting_date is null or btrim(new.location) = '' then
      raise exception 'Title, date and location are required before finalization' using errcode = '23514';
    end if;
    if not exists (
      select 1
      from public.documents document
      join public.document_categories category on category.id = document.category_id
      where document.id = new.document_id
        and document.workspace_id = new.workspace_id
        and document.mandate_id = new.mandate_id
        and category.workspace_id = new.workspace_id
        and category.mandate_id = new.mandate_id
        and category.name = 'Meeting PVs'
        and document.current_version_id is not null
        and document.deleted_at is null
    ) then
      raise exception 'Finalized PV document must belong to the same Meeting PV archive' using errcode = '23503';
    end if;
  end if;

  return new;
end
$$;

create trigger set_meeting_minutes_updated_at
before update on public.meeting_minutes
for each row execute function private.set_updated_at();

create trigger enforce_meeting_minutes_integrity
before insert or update on public.meeting_minutes
for each row execute function private.enforce_meeting_minutes_integrity();

alter table public.meeting_minutes enable row level security;
revoke all on public.meeting_minutes from anon, authenticated;
grant select, insert, update on public.meeting_minutes to authenticated;

create policy "authorized officers read meeting minutes" on public.meeting_minutes
for select to authenticated
using (exists (select 1 from public.workspaces workspace where workspace.id = meeting_minutes.workspace_id));

create policy "secretaries create active meeting minutes" on public.meeting_minutes
for insert to authenticated
with check (
  meeting_minutes.created_by = (select auth.uid())
  and meeting_minutes.updated_by = (select auth.uid())
  and meeting_minutes.status = 'draft'
  and exists (select 1 from public.mandates mandate where mandate.id = meeting_minutes.mandate_id and mandate.status = 'active')
  and exists (
    select 1
    from public.workspaces workspace
    join public.officer_accounts officer on officer.id = (select auth.uid())
    where workspace.id = meeting_minutes.workspace_id
      and workspace.type = 'SECRETARY'
      and workspace.unit_id = officer.unit_id
      and officer.role = 'SECRETARY'
      and officer.is_active
  )
);

create policy "secretaries update active meeting minutes" on public.meeting_minutes
for update to authenticated
using (
  meeting_minutes.status = 'draft'
  and exists (select 1 from public.mandates mandate where mandate.id = meeting_minutes.mandate_id and mandate.status = 'active')
  and exists (
    select 1 from public.workspaces workspace
    join public.officer_accounts officer on officer.id = (select auth.uid())
    where workspace.id = meeting_minutes.workspace_id
      and workspace.type = 'SECRETARY'
      and workspace.unit_id = officer.unit_id
      and officer.role = 'SECRETARY'
      and officer.is_active
  )
)
with check (
  meeting_minutes.updated_by = (select auth.uid())
  and exists (select 1 from public.mandates mandate where mandate.id = meeting_minutes.mandate_id and mandate.status = 'active')
  and exists (
    select 1 from public.workspaces workspace
    join public.officer_accounts officer on officer.id = (select auth.uid())
    where workspace.id = meeting_minutes.workspace_id
      and workspace.type = 'SECRETARY'
      and workspace.unit_id = officer.unit_id
      and officer.role = 'SECRETARY'
      and officer.is_active
  )
);
