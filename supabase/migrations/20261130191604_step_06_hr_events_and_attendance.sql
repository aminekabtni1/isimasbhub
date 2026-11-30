-- Step 06: HR events, public attendance submissions, and confirmed attendance.
-- Remote migration version: 20261130191604.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  mandate_id uuid not null references public.mandates(id) on delete restrict,
  unit_id uuid not null references public.organizational_units(id) on delete restrict,
  name text not null,
  event_date date not null,
  attendance_points smallint not null default 5,
  attendance_open boolean not null default false,
  public_token text not null default encode(extensions.gen_random_bytes(32), 'hex') unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_name_not_blank check (btrim(name) <> ''),
  constraint events_name_trimmed check (name = btrim(name)),
  constraint events_attendance_points_range check (
    attendance_points >= 0 and attendance_points <= 32767
  ),
  constraint events_public_token_format check (public_token ~ '^[0-9a-f]{64}$')
);

create table public.attendance_submissions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  submitted_full_name text not null,
  submitted_ieee_id text not null,
  source text not null,
  match_status text not null,
  matched_member_id uuid references public.members(id) on delete restrict,
  match_reason text not null,
  name_similarity numeric(5, 4),
  id_similarity numeric(5, 4),
  request_fingerprint text,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  constraint attendance_submissions_full_name_not_blank
    check (btrim(submitted_full_name) <> ''),
  constraint attendance_submissions_ieee_id_not_blank
    check (btrim(submitted_ieee_id) <> ''),
  constraint attendance_submissions_full_name_trimmed
    check (submitted_full_name = btrim(submitted_full_name)),
  constraint attendance_submissions_ieee_id_trimmed
    check (submitted_ieee_id = btrim(submitted_ieee_id)),
  constraint attendance_submissions_source_check
    check (source in ('qr', 'csv', 'manual')),
  constraint attendance_submissions_status_check
    check (match_status in ('auto_confirmed', 'pending', 'unmatched', 'confirmed', 'rejected')),
  constraint attendance_submissions_name_similarity_range
    check (name_similarity is null or (name_similarity >= 0 and name_similarity <= 1)),
  constraint attendance_submissions_id_similarity_range
    check (id_similarity is null or (id_similarity >= 0 and id_similarity <= 1)),
  constraint attendance_submissions_fingerprint_format
    check (request_fingerprint is null or request_fingerprint ~ '^[0-9a-f]{64}$'),
  constraint attendance_submissions_review_consistency check (
    (reviewed_by is null and reviewed_at is null)
    or (reviewed_by is not null and reviewed_at is not null)
  )
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  member_id uuid not null references public.members(id) on delete restrict,
  submission_id uuid references public.attendance_submissions(id) on delete restrict,
  recorded_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  constraint attendance_event_member_key unique (event_id, member_id),
  constraint attendance_submission_key unique (submission_id)
);

create index events_mandate_date_idx on public.events (mandate_id, event_date desc);
create index events_unit_id_idx on public.events (unit_id);
create index events_created_by_idx on public.events (created_by);
create index attendance_submissions_event_status_idx
  on public.attendance_submissions (event_id, match_status, submitted_at desc);
create index attendance_submissions_matched_member_id_idx
  on public.attendance_submissions (matched_member_id)
  where matched_member_id is not null;
create index attendance_submissions_rate_limit_idx
  on public.attendance_submissions (event_id, request_fingerprint, submitted_at desc)
  where request_fingerprint is not null and source = 'qr';
create index attendance_submissions_reviewed_by_idx
  on public.attendance_submissions (reviewed_by)
  where reviewed_by is not null;
create index attendance_event_confirmed_idx
  on public.attendance (event_id, confirmed_at desc);
create index attendance_member_id_idx on public.attendance (member_id);
create index attendance_recorded_by_idx
  on public.attendance (recorded_by)
  where recorded_by is not null;

create trigger events_set_updated_at
before update on public.events
for each row
execute function private.set_updated_at();

alter table public.events enable row level security;
alter table public.attendance_submissions enable row level security;
alter table public.attendance enable row level security;

revoke all on table public.events from anon, authenticated;
revoke all on table public.attendance_submissions from anon, authenticated;
revoke all on table public.attendance from anon, authenticated;

grant select, insert on table public.events to authenticated;
grant update (
  name, event_date, unit_id, attendance_points, attendance_open, updated_at
) on table public.events to authenticated;

grant select, insert on table public.attendance_submissions to authenticated;
grant update (
  match_status, matched_member_id, match_reason, name_similarity,
  id_similarity, reviewed_by, reviewed_at
) on table public.attendance_submissions to authenticated;

grant select, insert, delete on table public.attendance to authenticated;
grant update (member_id, submission_id, recorded_by, confirmed_at)
  on table public.attendance to authenticated;

create policy "hr and executive can read events"
on public.events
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

create policy "hr can create events for active mandates"
on public.events
for insert
to authenticated
with check (
  created_by = (select auth.uid())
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

create policy "hr can update active mandate events"
on public.events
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
  and exists (
    select 1
    from public.mandates as mandate
    where mandate.id = events.mandate_id
      and mandate.status = 'active'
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
  and exists (
    select 1
    from public.mandates as mandate
    where mandate.id = events.mandate_id
      and mandate.status = 'active'
  )
);

create policy "hr and executive can read attendance submissions"
on public.attendance_submissions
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

create policy "hr can create active mandate submissions"
on public.attendance_submissions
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
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance_submissions.event_id
      and mandate.status = 'active'
  )
);

create policy "hr can review active mandate submissions"
on public.attendance_submissions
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
  and exists (
    select 1
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance_submissions.event_id
      and mandate.status = 'active'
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
  and exists (
    select 1
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance_submissions.event_id
      and mandate.status = 'active'
  )
);

create policy "hr and executive can read confirmed attendance"
on public.attendance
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

create policy "hr can create active mandate attendance"
on public.attendance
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
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance.event_id
      and mandate.status = 'active'
  )
);

create policy "hr can correct active mandate attendance"
on public.attendance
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
  and exists (
    select 1
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance.event_id
      and mandate.status = 'active'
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
  and exists (
    select 1
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance.event_id
      and mandate.status = 'active'
  )
);

create policy "hr can remove active mandate attendance"
on public.attendance
for delete
to authenticated
using (
  exists (
    select 1
    from public.officer_accounts as officer
    where officer.id = (select auth.uid())
      and officer.is_active
      and officer.role = 'HR'
  )
  and exists (
    select 1
    from public.events as event
    join public.mandates as mandate on mandate.id = event.mandate_id
    where event.id = attendance.event_id
      and mandate.status = 'active'
  )
);
