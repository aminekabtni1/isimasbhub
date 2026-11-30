-- Step 07: immutable point ledger, configurable rules, and atomic attendance scoring.

create table public.scoring_rules (
  id uuid primary key default gen_random_uuid(),
  mandate_id uuid not null references public.mandates(id) on delete restrict,
  name text not null,
  default_points integer not null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scoring_rules_name_not_blank check (btrim(name) <> ''),
  constraint scoring_rules_name_trimmed check (name = btrim(name)),
  constraint scoring_rules_points_range check (default_points between -32768 and 32767)
);

create unique index scoring_rules_mandate_name_key
  on public.scoring_rules (mandate_id, lower(name));
create index scoring_rules_mandate_active_idx
  on public.scoring_rules (mandate_id, is_active);

create table public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  mandate_id uuid not null references public.mandates(id) on delete restrict,
  scoring_rule_id uuid references public.scoring_rules(id) on delete restrict,
  category_name text not null,
  points integer not null,
  contribution_date date not null,
  source text not null,
  event_id uuid references public.events(id) on delete restrict,
  attendance_id uuid references public.attendance(id) on delete restrict,
  adjustment_of uuid references public.point_transactions(id) on delete restrict,
  reason text,
  responsible_officer uuid references auth.users(id) on delete restrict,
  import_key text,
  created_at timestamptz not null default now(),
  constraint point_transactions_category_not_blank check (btrim(category_name) <> ''),
  constraint point_transactions_category_trimmed check (category_name = btrim(category_name)),
  constraint point_transactions_source_check check (source in ('attendance', 'manual', 'csv', 'adjustment', 'backfill')),
  constraint point_transactions_reason_trimmed check (reason is null or (reason = btrim(reason) and reason <> '')),
  constraint point_transactions_import_key_format check (import_key is null or import_key ~ '^[0-9a-f]{64}$')
);

create unique index point_transactions_import_key_key
  on public.point_transactions (mandate_id, import_key)
  where import_key is not null;
create unique index point_transactions_attendance_base_key
  on public.point_transactions (attendance_id)
  where attendance_id is not null and source in ('attendance', 'backfill') and adjustment_of is null;
create index point_transactions_mandate_date_idx
  on public.point_transactions (mandate_id, contribution_date desc);
create index point_transactions_member_date_idx
  on public.point_transactions (member_id, contribution_date desc);
create index point_transactions_rule_id_idx on public.point_transactions (scoring_rule_id);
create index point_transactions_event_id_idx on public.point_transactions (event_id);
create index point_transactions_adjustment_of_idx on public.point_transactions (adjustment_of);
create index point_transactions_responsible_officer_idx on public.point_transactions (responsible_officer);

alter table public.scoring_rules enable row level security;
alter table public.point_transactions enable row level security;

revoke all on table public.scoring_rules from anon, authenticated;
revoke all on table public.point_transactions from anon, authenticated;
grant select, insert, update on table public.scoring_rules to authenticated;
grant select, insert on table public.point_transactions to authenticated;

create policy "hr and executive can read scoring rules"
on public.scoring_rules for select to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active
      and officer.role in ('HR', 'EXECUTIVE')
  )
);

create policy "hr can create active mandate scoring rules"
on public.scoring_rules for insert to authenticated
with check (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active and officer.role = 'HR'
  )
  and created_by = (select auth.uid())
  and exists (select 1 from public.mandates mandate where mandate.id = mandate_id and mandate.status = 'active')
);

create policy "hr can update active mandate scoring rules"
on public.scoring_rules for update to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active and officer.role = 'HR'
  )
  and exists (select 1 from public.mandates mandate where mandate.id = mandate_id and mandate.status = 'active')
)
with check (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active and officer.role = 'HR'
  )
  and exists (select 1 from public.mandates mandate where mandate.id = mandate_id and mandate.status = 'active')
);

create policy "hr and executive can read point transactions"
on public.point_transactions for select to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active
      and officer.role in ('HR', 'EXECUTIVE')
  )
);

create policy "hr can award active mandate points"
on public.point_transactions for insert to authenticated
with check (
  source in ('manual', 'csv', 'adjustment')
  and responsible_officer = (select auth.uid())
  and exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active and officer.role = 'HR'
  )
  and exists (select 1 from public.mandates mandate where mandate.id = mandate_id and mandate.status = 'active')
);

create trigger set_scoring_rules_updated_at
before update on public.scoring_rules
for each row execute function private.set_updated_at();

insert into public.scoring_rules (mandate_id, name, default_points)
select mandate.id, rule.name, rule.points
from public.mandates mandate
cross join (values
  ('Attendance'::text, 5),
  ('Organizing Committee (OC)'::text, 10),
  ('Technical contribution'::text, 15)
) as rule(name, points)
where mandate.name = '2026/2027'
on conflict do nothing;

alter table public.events alter column attendance_points drop default;

create function private.set_event_attendance_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.attendance_points is null then
    select rule.default_points into new.attendance_points
    from public.scoring_rules rule
    where rule.mandate_id = new.mandate_id
      and lower(rule.name) = 'attendance'
      and rule.is_active
    limit 1;
    if new.attendance_points is null then
      raise exception 'No active Attendance scoring rule exists for this mandate' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.set_event_attendance_default() from public, anon, authenticated;
create trigger set_event_attendance_default
before insert on public.events for each row execute function private.set_event_attendance_default();

alter table public.attendance
  add column invalidated_at timestamptz,
  add column invalidated_by uuid references auth.users(id) on delete restrict,
  add column invalidation_reason text,
  add constraint attendance_invalidation_consistency check (
    (invalidated_at is null and invalidated_by is null and invalidation_reason is null)
    or (invalidated_at is not null and invalidation_reason is not null and btrim(invalidation_reason) <> '')
  );
create index attendance_invalidated_by_idx on public.attendance (invalidated_by) where invalidated_by is not null;

create function private.validate_point_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  rule_mandate uuid;
  event_mandate uuid;
begin
  if not exists (
    select 1 from public.mandate_members registration
    where registration.mandate_id = new.mandate_id and registration.member_id = new.member_id
  ) then
    raise exception 'Member is not registered in the transaction mandate' using errcode = '23514';
  end if;
  if new.scoring_rule_id is not null then
    select rule.mandate_id into rule_mandate from public.scoring_rules rule where rule.id = new.scoring_rule_id;
    if rule_mandate is distinct from new.mandate_id then
      raise exception 'Scoring rule belongs to a different mandate' using errcode = '23514';
    end if;
  end if;
  if new.event_id is not null then
    select event.mandate_id into event_mandate from public.events event where event.id = new.event_id;
    if event_mandate is distinct from new.mandate_id then
      raise exception 'Event belongs to a different mandate' using errcode = '23514';
    end if;
  end if;
  if new.source in ('manual', 'csv') and new.responsible_officer is null then
    raise exception 'Manual and CSV awards require a responsible officer' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_point_transaction() from public, anon, authenticated;
create trigger validate_point_transaction
before insert on public.point_transactions for each row execute function private.validate_point_transaction();

create function private.score_attendance_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.events%rowtype;
  attendance_rule uuid;
  base_transaction uuid;
  current_balance integer;
begin
  if tg_op = 'DELETE' then
    raise exception 'Confirmed attendance is immutable; invalidate it through the attendance review workflow' using errcode = '42501';
  end if;

  select * into event_row from public.events event where event.id = new.event_id;
  if not exists (
    select 1 from public.mandate_members registration
    where registration.mandate_id = event_row.mandate_id and registration.member_id = new.member_id
  ) then
    raise exception 'Attendance member is not registered in the event mandate' using errcode = '23514';
  end if;

  select rule.id into attendance_rule
  from public.scoring_rules rule
  where rule.mandate_id = event_row.mandate_id and lower(rule.name) = 'attendance'
  order by rule.created_at limit 1;

  if tg_op = 'INSERT' then
    insert into public.point_transactions (
      member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date,
      source, event_id, attendance_id, responsible_officer
    ) values (
      new.member_id, event_row.mandate_id, attendance_rule, 'Attendance', event_row.attendance_points,
      event_row.event_date, 'attendance', event_row.id, new.id, new.recorded_by
    ) on conflict do nothing;
    return new;
  end if;

  select transaction.id into base_transaction
  from public.point_transactions transaction
  where transaction.attendance_id = new.id and transaction.adjustment_of is null
  order by transaction.created_at limit 1;

  if old.member_id is distinct from new.member_id then
    select coalesce(sum(transaction.points), 0) into current_balance
    from public.point_transactions transaction
    where transaction.attendance_id = new.id and transaction.member_id = old.member_id;
    if current_balance <> 0 then
      insert into public.point_transactions (
        member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
        event_id, attendance_id, adjustment_of, reason, responsible_officer
      ) values (
        old.member_id, event_row.mandate_id, attendance_rule, 'Attendance correction', -current_balance,
        event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
        coalesce(new.invalidation_reason, 'Attendance member corrected'), new.recorded_by
      );
    end if;
    if new.invalidated_at is null then
      insert into public.point_transactions (
        member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
        event_id, attendance_id, adjustment_of, reason, responsible_officer
      ) values (
        new.member_id, event_row.mandate_id, attendance_rule, 'Attendance correction', event_row.attendance_points,
        event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
        coalesce(new.invalidation_reason, 'Attendance member corrected'), new.recorded_by
      );
    end if;
  elsif old.invalidated_at is null and new.invalidated_at is not null then
    select coalesce(sum(transaction.points), 0) into current_balance
    from public.point_transactions transaction
    where transaction.attendance_id = new.id and transaction.member_id = new.member_id;
    if current_balance <> 0 then
      insert into public.point_transactions (
        member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
        event_id, attendance_id, adjustment_of, reason, responsible_officer
      ) values (
        new.member_id, event_row.mandate_id, attendance_rule, 'Attendance invalidation', -current_balance,
        event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
        new.invalidation_reason, new.invalidated_by
      );
    end if;
  elsif old.invalidated_at is not null and new.invalidated_at is null then
    insert into public.point_transactions (
      member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
      event_id, attendance_id, adjustment_of, reason, responsible_officer
    ) values (
      new.member_id, event_row.mandate_id, attendance_rule, 'Attendance reinstatement', event_row.attendance_points,
      event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
      'Attendance reinstated', new.recorded_by
    );
  end if;
  return new;
end;
$$;
revoke all on function private.score_attendance_change() from public, anon, authenticated;
create trigger prevent_attendance_delete
before delete on public.attendance
for each row execute function private.score_attendance_change();
create trigger score_attendance_change
after insert or update of member_id, invalidated_at on public.attendance
for each row execute function private.score_attendance_change();

drop policy if exists "hr can remove active mandate attendance" on public.attendance;
revoke delete on table public.attendance from authenticated;

create function public.review_attendance_submission(
  submission_id uuid,
  event_id uuid,
  member_id uuid,
  decision text,
  reason text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  actor uuid := auth.uid();
  attendance_row public.attendance%rowtype;
begin
  if not exists (
    select 1 from public.officer_accounts officer
    where officer.id = actor and officer.is_active and officer.role = 'HR'
  ) then raise exception 'HR authorization required' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.events event join public.mandates mandate on mandate.id = event.mandate_id
    where event.id = review_attendance_submission.event_id and mandate.status = 'active' and event.deleted_at is null
  ) then raise exception 'Active event required' using errcode = '42501'; end if;

  select * into attendance_row from public.attendance attendance
  where attendance.submission_id = review_attendance_submission.submission_id
  for update;

  if decision = 'reject' then
    if attendance_row.id is not null and attendance_row.invalidated_at is null then
      update public.attendance set invalidated_at = now(), invalidated_by = actor,
        invalidation_reason = coalesce(nullif(btrim(reason), ''), 'Rejected by HR review')
      where id = attendance_row.id;
    end if;
    update public.attendance_submissions set match_status = 'rejected', matched_member_id = null,
      match_reason = coalesce(nullif(btrim(reason), ''), 'Rejected by HR review.'),
      reviewed_at = now(), reviewed_by = actor
    where id = review_attendance_submission.submission_id and attendance_submissions.event_id = review_attendance_submission.event_id;
    return 'rejected';
  end if;
  if decision <> 'confirm' or member_id is null then raise exception 'Invalid attendance decision'; end if;

  if attendance_row.id is null then
    insert into public.attendance (event_id, member_id, recorded_by, submission_id)
    values (review_attendance_submission.event_id, review_attendance_submission.member_id, actor, review_attendance_submission.submission_id);
  else
    update public.attendance set member_id = review_attendance_submission.member_id,
      recorded_by = actor, confirmed_at = now(), invalidated_at = null,
      invalidated_by = null, invalidation_reason = null
    where id = attendance_row.id;
  end if;
  update public.attendance_submissions set match_status = 'confirmed', matched_member_id = review_attendance_submission.member_id,
    match_reason = coalesce(nullif(btrim(reason), ''), 'Confirmed or corrected by HR review.'),
    reviewed_at = now(), reviewed_by = actor
  where id = review_attendance_submission.submission_id and attendance_submissions.event_id = review_attendance_submission.event_id;
  return 'confirmed';
end;
$$;
revoke all on function public.review_attendance_submission(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_attendance_submission(uuid, uuid, uuid, text, text) to authenticated;

-- Existing confirmed attendance receives one immutable base award. The unique partial index makes this idempotent.
insert into public.point_transactions (
  member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date,
  source, event_id, attendance_id, responsible_officer
)
select attendance.member_id, event.mandate_id, rule.id, 'Attendance', event.attendance_points,
  event.event_date, 'backfill', event.id, attendance.id, attendance.recorded_by
from public.attendance attendance
join public.events event on event.id = attendance.event_id
left join public.scoring_rules rule on rule.mandate_id = event.mandate_id and lower(rule.name) = 'attendance'
on conflict do nothing;

