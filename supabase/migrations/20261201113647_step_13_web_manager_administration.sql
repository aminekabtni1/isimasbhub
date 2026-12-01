-- Step 13: Web Manager administration, audit history and atomic mandate setup.

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in (
    'account_provisioned',
    'password_reset',
    'account_activated',
    'account_deactivated',
    'sessions_invalidated',
    'mandate_transitioned'
  )),
  target_username text,
  mandate_id uuid references public.mandates(id) on delete restrict,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint admin_audit_target check (
    target_username is null or (target_username = btrim(target_username) and target_username <> '')
  ),
  constraint admin_audit_details_object check (jsonb_typeof(details) = 'object')
);

create index admin_audit_log_created_at_idx on public.admin_audit_log(created_at desc);
create index admin_audit_log_actor_idx on public.admin_audit_log(actor_id);
create index admin_audit_log_mandate_idx on public.admin_audit_log(mandate_id) where mandate_id is not null;

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;

create policy "admin reads technical audit history"
on public.admin_audit_log
for select
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts officer
    where officer.id = (select auth.uid())
      and officer.role = 'ADMIN'
      and officer.is_active
  )
);

insert into public.document_categories (mandate_id, workspace_id, name, is_handover)
select mandate.id, workspace.id, category.name, category.name = 'Handover'
from public.mandates mandate
cross join public.workspaces workspace
cross join (values
  ('Technical documentation'),
  ('Maintenance records'),
  ('Handover'),
  ('Other documents')
) as category(name)
where workspace.type = 'ADMIN'
on conflict do nothing;

create or replace function public.initialize_new_mandate(new_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  previous_mandate public.mandates%rowtype;
  created_mandate_id uuid;
  normalized_name text := btrim(new_name);
begin
  if actor is null or not exists (
    select 1 from public.officer_accounts officer
    where officer.id = actor and officer.role = 'ADMIN' and officer.is_active
  ) then
    raise exception 'Only the active Web Manager can initialize a mandate' using errcode = '42501';
  end if;

  if normalized_name is null or normalized_name = '' or char_length(normalized_name) > 100 then
    raise exception 'Mandate name must contain between 1 and 100 characters' using errcode = '22023';
  end if;

  select * into previous_mandate
  from public.mandates
  where status = 'active'
  for update;

  if previous_mandate.id is null then
    raise exception 'An active mandate is required for transition' using errcode = '23514';
  end if;

  if exists (select 1 from public.mandates mandate where lower(mandate.name) = lower(normalized_name)) then
    raise exception 'Mandate name already exists' using errcode = '23505';
  end if;

  update public.mandates set status = 'archived' where id = previous_mandate.id;
  insert into public.mandates (name, start_date, end_date, status)
  values (normalized_name, null, null, 'active')
  returning id into created_mandate_id;

  insert into public.document_categories (mandate_id, workspace_id, name, is_handover)
  select created_mandate_id, workspace.id, category.name, category.name = 'Handover'
  from public.workspaces workspace
  cross join lateral (
    select category_name as name
    from (
      values
        ('HR', 'Handover'),
        ('SECRETARY', 'Meeting PVs'),
        ('SECRETARY', 'Annual reports'),
        ('SECRETARY', 'Monthly reports'),
        ('SECRETARY', 'Event reports'),
        ('SECRETARY', 'Official correspondence'),
        ('SECRETARY', 'Templates'),
        ('SECRETARY', 'Handover'),
        ('SECRETARY', 'Other documents'),
        ('TREASURER', 'Invoices'),
        ('TREASURER', 'Receipts'),
        ('TREASURER', 'Sponsorships'),
        ('TREASURER', 'Financial reports'),
        ('TREASURER', 'Handover'),
        ('TREASURER', 'Other documents'),
        ('EXECUTIVE', 'Executive documents'),
        ('EXECUTIVE', 'Official correspondence'),
        ('EXECUTIVE', 'Handover'),
        ('EXECUTIVE', 'Other documents'),
        ('ADMIN', 'Technical documentation'),
        ('ADMIN', 'Maintenance records'),
        ('ADMIN', 'Handover'),
        ('ADMIN', 'Other documents'),
        ('FUNDING', 'Funding Files')
    ) defaults(workspace_type, category_name)
    where defaults.workspace_type = workspace.type
  ) category;

  insert into public.scoring_rules (mandate_id, name, default_points, created_by)
  values
    (created_mandate_id, 'Attendance', 5, actor),
    (created_mandate_id, 'Organizing Committee (OC)', 10, actor),
    (created_mandate_id, 'Technical contribution', 15, actor);

  insert into public.admin_audit_log (actor_id, action, mandate_id, details)
  values (
    actor,
    'mandate_transitioned',
    created_mandate_id,
    jsonb_build_object(
      'previous_mandate_id', previous_mandate.id,
      'previous_mandate_name', previous_mandate.name,
      'new_mandate_name', normalized_name
    )
  );

  return created_mandate_id;
end
$$;

revoke all on function public.initialize_new_mandate(text) from public, anon;
grant execute on function public.initialize_new_mandate(text) to authenticated;
