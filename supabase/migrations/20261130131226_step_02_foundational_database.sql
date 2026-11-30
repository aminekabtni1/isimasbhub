-- Step 02: foundational database for ISIMA SBHub.
-- Remote migration version: 20261130131226.
-- Authorization policies are intentionally deferred. RLS is enabled with no
-- policies so anon and authenticated requests are denied by default.

create table public.organizational_units (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  created_at timestamptz not null default now(),
  constraint organizational_units_code_key unique (code),
  constraint organizational_units_code_format_check
    check (code in ('SB', 'CS', 'CIS', 'RAS', 'WIE')),
  constraint organizational_units_name_not_blank_check
    check (btrim(name) <> '')
);

create table public.mandates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date,
  end_date date,
  status text not null,
  created_at timestamptz not null default now(),
  constraint mandates_name_key unique (name),
  constraint mandates_name_not_blank_check
    check (btrim(name) <> ''),
  constraint mandates_status_check
    check (status in ('active', 'archived')),
  constraint mandates_date_order_check
    check (start_date is null or end_date is null or start_date <= end_date)
);

-- A partial unique index allows many archived mandates but at most one active one.
create unique index mandates_one_active_idx
  on public.mandates (status)
  where status = 'active';

create table public.officer_accounts (
  id uuid primary key,
  username text not null,
  role text not null,
  unit_id uuid not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint officer_accounts_id_fkey
    foreign key (id) references auth.users (id) on delete cascade,
  constraint officer_accounts_username_key unique (username),
  constraint officer_accounts_username_not_blank_check
    check (btrim(username) <> ''),
  constraint officer_accounts_role_check
    check (role in ('HR', 'SECRETARY', 'TREASURER', 'EXECUTIVE', 'ADMIN')),
  constraint officer_accounts_unit_id_fkey
    foreign key (unit_id) references public.organizational_units (id)
      on update cascade on delete restrict
);

create index officer_accounts_unit_id_idx
  on public.officer_accounts (unit_id);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,
  unit_id uuid not null,
  created_at timestamptz not null default now(),
  constraint workspaces_name_not_blank_check
    check (btrim(name) <> ''),
  constraint workspaces_type_check
    check (type in ('HR', 'SECRETARY', 'TREASURER', 'EXECUTIVE', 'ADMIN', 'FUNDING')),
  constraint workspaces_unit_id_fkey
    foreign key (unit_id) references public.organizational_units (id)
      on update cascade on delete restrict,
  constraint workspaces_unit_id_type_key unique (unit_id, type)
);

alter table public.organizational_units enable row level security;
alter table public.mandates enable row level security;
alter table public.officer_accounts enable row level security;
alter table public.workspaces enable row level security;

insert into public.organizational_units (code, name)
values
  ('SB', 'Student Branch'),
  ('CS', 'Computer Society'),
  ('CIS', 'Computational Intelligence Society'),
  ('RAS', 'Robotics and Automation Society'),
  ('WIE', 'Women in Engineering');

insert into public.mandates (name, start_date, end_date, status)
values ('2026/2027', null, null, 'active');

insert into public.workspaces (name, type, unit_id)
select seed.name, seed.type, units.id
from (
  values
    ('SB HR Workspace', 'HR', 'SB'),
    ('SB Secretary Workspace', 'SECRETARY', 'SB'),
    ('CS Secretary Workspace', 'SECRETARY', 'CS'),
    ('CIS Secretary Workspace', 'SECRETARY', 'CIS'),
    ('RAS Secretary Workspace', 'SECRETARY', 'RAS'),
    ('WIE Secretary Workspace', 'SECRETARY', 'WIE'),
    ('SB Treasurer Workspace', 'TREASURER', 'SB'),
    ('CS Treasurer Workspace', 'TREASURER', 'CS'),
    ('CIS Treasurer Workspace', 'TREASURER', 'CIS'),
    ('RAS Treasurer Workspace', 'TREASURER', 'RAS'),
    ('WIE Treasurer Workspace', 'TREASURER', 'WIE'),
    ('Chair and Vice Chair Executive Workspace', 'EXECUTIVE', 'SB'),
    ('Web Manager Workspace', 'ADMIN', 'SB'),
    ('SB Funding Area', 'FUNDING', 'SB'),
    ('CS Funding Area', 'FUNDING', 'CS'),
    ('CIS Funding Area', 'FUNDING', 'CIS'),
    ('RAS Funding Area', 'FUNDING', 'RAS'),
    ('WIE Funding Area', 'FUNDING', 'WIE')
) as seed(name, type, unit_code)
join public.organizational_units as units
  on units.code = seed.unit_code;
