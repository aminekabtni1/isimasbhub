-- Step 05: durable member identities and mandate registrations.
-- Remote migration version: 20261130183920.

create table public.members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  ieee_id text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_full_name_not_blank check (btrim(full_name) <> ''),
  constraint members_ieee_id_not_blank check (btrim(ieee_id) <> ''),
  constraint members_full_name_trimmed check (full_name = btrim(full_name)),
  constraint members_ieee_id_trimmed check (ieee_id = btrim(ieee_id))
);

create table public.mandate_members (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  mandate_id uuid not null references public.mandates(id) on delete restrict,
  registered_at timestamptz not null default now(),
  constraint mandate_members_member_mandate_key unique (member_id, mandate_id)
);

create index mandate_members_mandate_id_idx
  on public.mandate_members (mandate_id);

create function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.set_updated_at()
  from public, anon, authenticated, service_role;

create trigger members_set_updated_at
before update on public.members
for each row
execute function private.set_updated_at();

alter table public.members enable row level security;
alter table public.mandate_members enable row level security;

revoke all on table public.members from anon;
revoke all on table public.mandate_members from anon;

revoke all on table public.members from authenticated;
revoke all on table public.mandate_members from authenticated;

grant select, insert, update on table public.members to authenticated;
grant select, insert on table public.mandate_members to authenticated;

create policy "hr and executive can read members"
on public.members
for select
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role in ('HR', 'EXECUTIVE')
  )
);

create policy "hr can create members"
on public.members
for insert
to authenticated
with check (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
);

create policy "hr can update members"
on public.members
for update
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
)
with check (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
);

create policy "hr and executive can read mandate registrations"
on public.mandate_members
for select
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role in ('HR', 'EXECUTIVE')
  )
);

create policy "hr can register members in active mandates"
on public.mandate_members
for insert
to authenticated
with check (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
  and exists (
    select 1
    from public.mandates as mandate
    where mandate.id = mandate_members.mandate_id
      and mandate.status = 'active'
  )
);
