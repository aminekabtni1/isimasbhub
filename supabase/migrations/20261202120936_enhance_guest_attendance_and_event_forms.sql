-- Guest attendance, configurable event identity fields, and auditable corrections.

alter table public.events
  add column full_name_required boolean not null default true,
  add column ieee_id_required boolean not null default false,
  add constraint events_attendance_identity_required
    check (full_name_required or ieee_id_required);

grant update (full_name_required, ieee_id_required) on table public.events to authenticated;

alter table public.attendance_submissions
  alter column submitted_full_name drop not null,
  alter column submitted_ieee_id drop not null,
  drop constraint attendance_submissions_full_name_not_blank,
  drop constraint attendance_submissions_ieee_id_not_blank,
  drop constraint attendance_submissions_full_name_trimmed,
  drop constraint attendance_submissions_ieee_id_trimmed,
  add constraint attendance_submissions_identity_present
    check (nullif(btrim(coalesce(submitted_full_name, '')), '') is not null
      or nullif(btrim(coalesce(submitted_ieee_id, '')), '') is not null),
  add constraint attendance_submissions_full_name_valid
    check (submitted_full_name is null or (submitted_full_name = btrim(submitted_full_name) and submitted_full_name <> '')),
  add constraint attendance_submissions_ieee_id_valid
    check (submitted_ieee_id is null or (submitted_ieee_id = btrim(submitted_ieee_id) and submitted_ieee_id <> ''));

alter table public.attendance
  alter column member_id drop not null,
  add column attendee_full_name text,
  add column attendee_ieee_id text;

update public.attendance as attendance
set attendee_full_name = coalesce(
      (select submission.submitted_full_name from public.attendance_submissions submission where submission.id = attendance.submission_id),
      (select member.full_name from public.members member where member.id = attendance.member_id)
    ),
    attendee_ieee_id = coalesce(
      (select submission.submitted_ieee_id from public.attendance_submissions submission where submission.id = attendance.submission_id),
      (select member.ieee_id from public.members member where member.id = attendance.member_id)
    );

alter table public.attendance
  alter column attendee_full_name set not null,
  add constraint attendance_attendee_full_name_not_blank check (btrim(attendee_full_name) <> ''),
  add constraint attendance_attendee_full_name_trimmed check (attendee_full_name = btrim(attendee_full_name)),
  add constraint attendance_attendee_ieee_id_valid
    check (attendee_ieee_id is null or (attendee_ieee_id = btrim(attendee_ieee_id) and attendee_ieee_id <> ''));

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance(id) on delete restrict,
  event_id uuid not null references public.events(id) on delete restrict,
  action text not null check (action in ('edit', 'associate', 'disassociate', 'remove', 'restore')),
  old_full_name text not null,
  new_full_name text not null,
  old_ieee_id text,
  new_ieee_id text,
  old_member_id uuid references public.members(id) on delete restrict,
  new_member_id uuid references public.members(id) on delete restrict,
  reason text not null check (btrim(reason) <> '' and reason = btrim(reason)),
  corrected_by uuid not null references auth.users(id) on delete restrict,
  corrected_at timestamptz not null default now()
);

create index attendance_corrections_attendance_idx
  on public.attendance_corrections (attendance_id, corrected_at desc);
create index attendance_corrections_event_idx
  on public.attendance_corrections (event_id, corrected_at desc);

alter table public.attendance_corrections enable row level security;
revoke all on table public.attendance_corrections from public, anon, authenticated;
grant select on table public.attendance_corrections to authenticated;

create policy "hr and executive can read attendance corrections"
on public.attendance_corrections for select to authenticated
using (
  exists (
    select 1 from public.officer_accounts officer
    where officer.id = (select auth.uid()) and officer.is_active
      and officer.role in ('HR', 'EXECUTIVE')
  )
);

create or replace function private.score_attendance_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  event_row public.events%rowtype;
  attendance_rule uuid;
  base_transaction uuid;
  current_balance integer;
begin
  if tg_op = 'DELETE' then
    raise exception 'Confirmed attendance is immutable; remove it through the attendance correction workflow' using errcode = '42501';
  end if;

  select * into event_row from public.events event where event.id = new.event_id;

  if new.member_id is not null and not exists (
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
    if new.member_id is not null and new.invalidated_at is null then
      insert into public.point_transactions (
        member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date,
        source, event_id, attendance_id, responsible_officer
      ) values (
        new.member_id, event_row.mandate_id, attendance_rule, 'Attendance', event_row.attendance_points,
        event_row.event_date, 'attendance', event_row.id, new.id, new.recorded_by
      ) on conflict do nothing;
    end if;
    return new;
  end if;

  select transaction.id into base_transaction
  from public.point_transactions transaction
  where transaction.attendance_id = new.id and transaction.adjustment_of is null
  order by transaction.created_at limit 1;

  if old.member_id is distinct from new.member_id then
    if old.member_id is not null then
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
          coalesce(new.invalidation_reason, 'Attendance association corrected'), new.recorded_by
        );
      end if;
    end if;

    if new.member_id is not null and new.invalidated_at is null then
      if base_transaction is null then
        insert into public.point_transactions (
          member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date,
          source, event_id, attendance_id, responsible_officer
        ) values (
          new.member_id, event_row.mandate_id, attendance_rule, 'Attendance', event_row.attendance_points,
          event_row.event_date, 'attendance', event_row.id, new.id, new.recorded_by
        ) on conflict do nothing;
      else
        insert into public.point_transactions (
          member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
          event_id, attendance_id, adjustment_of, reason, responsible_officer
        ) values (
          new.member_id, event_row.mandate_id, attendance_rule, 'Attendance correction', event_row.attendance_points,
          event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
          'Attendance association corrected', new.recorded_by
        );
      end if;
    end if;
  elsif old.invalidated_at is null and new.invalidated_at is not null and new.member_id is not null then
    select coalesce(sum(transaction.points), 0) into current_balance
    from public.point_transactions transaction
    where transaction.attendance_id = new.id and transaction.member_id = new.member_id;
    if current_balance <> 0 then
      insert into public.point_transactions (
        member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
        event_id, attendance_id, adjustment_of, reason, responsible_officer
      ) values (
        new.member_id, event_row.mandate_id, attendance_rule, 'Attendance removal', -current_balance,
        event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
        new.invalidation_reason, new.invalidated_by
      );
    end if;
  elsif old.invalidated_at is not null and new.invalidated_at is null and new.member_id is not null then
    insert into public.point_transactions (
      member_id, mandate_id, scoring_rule_id, category_name, points, contribution_date, source,
      event_id, attendance_id, adjustment_of, reason, responsible_officer
    ) values (
      new.member_id, event_row.mandate_id, attendance_rule, 'Attendance restoration', event_row.attendance_points,
      event_row.event_date, 'adjustment', event_row.id, new.id, base_transaction,
      'Attendance restored', new.recorded_by
    );
  end if;
  return new;
end;
$$;
revoke all on function private.score_attendance_change() from public, anon, authenticated;

drop function public.get_public_attendance_event(text);
create function public.get_public_attendance_event(event_token text)
returns table (
  name text,
  event_date date,
  attendance_open boolean,
  unit_code text,
  mandate_status text,
  full_name_required boolean,
  ieee_id_required boolean
)
language sql
security definer
set search_path = ''
as $$
  select event.name, event.event_date, event.attendance_open, unit.code, mandate.status,
    event.full_name_required, event.ieee_id_required
  from public.events event
  join public.organizational_units unit on unit.id = event.unit_id
  join public.mandates mandate on mandate.id = event.mandate_id
  where event.public_token = event_token
    and event.deleted_at is null
    and event_token ~ '^[0-9a-f]{64}$'
  limit 1;
$$;
revoke all on function public.get_public_attendance_event(text) from public, authenticated;
grant execute on function public.get_public_attendance_event(text) to anon, service_role;

create or replace function private.submit_public_attendance_internal(
  event_token text,
  full_name text,
  ieee_id text,
  request_fingerprint text
)
returns table (submission_id uuid, match_status text, attendance_created boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  v_event_token text := event_token;
  v_full_name text := nullif(btrim(coalesce(full_name, '')), '');
  v_ieee_id text := nullif(btrim(coalesce(ieee_id, '')), '');
  v_request_fingerprint text := request_fingerprint;
  v_event record;
  v_normalized_name text;
  v_normalized_id text;
  v_best_member_id uuid;
  v_best_name_similarity numeric;
  v_best_id_similarity numeric;
  v_exact_id boolean := false;
  v_best_score numeric;
  v_plausible_count integer := 0;
  v_selected_member_id uuid;
  v_selected_status text;
  v_selected_reason text;
  v_submission_id uuid;
  v_attendance_id uuid;
  v_existing record;
begin
  if v_event_token is null or v_event_token !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_link';
  end if;
  if v_request_fingerprint is null or v_request_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'invalid_request_fingerprint';
  end if;

  select event.id, event.mandate_id, event.attendance_open, event.full_name_required,
    event.ieee_id_required, mandate.status
  into v_event
  from public.events event
  join public.mandates mandate on mandate.id = event.mandate_id
  where event.public_token = v_event_token and event.deleted_at is null
  limit 1;

  if v_event.id is null then raise exception using errcode = 'P0001', message = 'invalid_attendance_link'; end if;
  if not v_event.attendance_open or v_event.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'attendance_closed';
  end if;
  if (v_event.full_name_required and v_full_name is null)
    or (v_event.ieee_id_required and v_ieee_id is null)
    or (v_full_name is null and v_ieee_id is null)
    or length(coalesce(v_full_name, '')) > 200
    or length(coalesce(v_ieee_id, '')) > 64 then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_details';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_event.id::text || v_request_fingerprint, 0));

  select submission.id, submission.match_status, attendance.id as attendance_id
  into v_existing
  from public.attendance_submissions submission
  left join public.attendance attendance on attendance.submission_id = submission.id
  where submission.event_id = v_event.id
    and submission.request_fingerprint = v_request_fingerprint
    and submission.submitted_at >= now() - interval '10 minutes'
  order by submission.submitted_at desc limit 1;
  if v_existing.id is not null then
    return query select v_existing.id, v_existing.match_status, v_existing.attendance_id is not null;
    return;
  end if;

  v_normalized_name := private.normalize_attendance_name(coalesce(v_full_name, ''));
  v_normalized_id := private.normalize_attendance_ieee_id(coalesce(v_ieee_id, ''));

  select member.id,
    case when v_full_name is null then 0 else private.attendance_similarity(v_normalized_name, private.normalize_attendance_name(member.full_name)) end,
    case when v_ieee_id is null then 0 else private.attendance_similarity(v_normalized_id, private.normalize_attendance_ieee_id(member.ieee_id)) end,
    v_ieee_id is not null and private.normalize_attendance_ieee_id(member.ieee_id) = v_normalized_id
  into v_best_member_id, v_best_name_similarity, v_best_id_similarity, v_exact_id
  from public.mandate_members registration
  join public.members member on member.id = registration.member_id
  where registration.mandate_id = v_event.mandate_id
  order by (v_ieee_id is not null and private.normalize_attendance_ieee_id(member.ieee_id) = v_normalized_id) desc,
    ((case when v_full_name is null then 0 else private.attendance_similarity(v_normalized_name, private.normalize_attendance_name(member.full_name)) end)
    + (case when v_ieee_id is null then 0 else private.attendance_similarity(v_normalized_id, private.normalize_attendance_ieee_id(member.ieee_id)) end)) desc
  limit 1;

  if v_best_member_id is null then
    v_selected_status := 'unmatched'; v_selected_reason := 'No registered member match was found.';
  elsif v_exact_id and v_full_name is not null and v_best_name_similarity >= 0.85 then
    v_selected_status := 'auto_confirmed'; v_selected_member_id := v_best_member_id;
    v_selected_reason := 'Exact IEEE ID and high name similarity.';
  elsif v_exact_id then
    v_selected_status := 'pending'; v_selected_member_id := v_best_member_id;
    v_selected_reason := case when v_full_name is null then 'Exact IEEE ID requires HR verification because no name was supplied.' else 'Exact IEEE ID conflicts with the submitted name.' end;
  elsif v_best_name_similarity >= 0.85 or v_best_id_similarity >= 0.75 then
    v_best_score := v_best_name_similarity + v_best_id_similarity;
    select count(*) into v_plausible_count
    from public.mandate_members registration join public.members member on member.id = registration.member_id
    where registration.mandate_id = v_event.mandate_id
      and ((v_full_name is not null and private.attendance_similarity(v_normalized_name, private.normalize_attendance_name(member.full_name)) >= 0.85)
        or (v_ieee_id is not null and private.attendance_similarity(v_normalized_id, private.normalize_attendance_ieee_id(member.ieee_id)) >= 0.75))
      and abs(((case when v_full_name is null then 0 else private.attendance_similarity(v_normalized_name, private.normalize_attendance_name(member.full_name)) end)
        + (case when v_ieee_id is null then 0 else private.attendance_similarity(v_normalized_id, private.normalize_attendance_ieee_id(member.ieee_id)) end)) - v_best_score) < 0.08;
    v_selected_status := 'pending';
    v_selected_member_id := case when v_plausible_count > 1 then null else v_best_member_id end;
    v_selected_reason := case when v_plausible_count > 1 then 'Multiple registered members are similarly plausible.' when v_ieee_id is null then 'Name-only match requires HR verification.' else 'Similar identity requires HR verification.' end;
  else
    v_selected_status := 'unmatched'; v_selected_reason := 'No registered member match was found.';
  end if;

  insert into public.attendance_submissions (
    event_id, submitted_full_name, submitted_ieee_id, source, match_status, matched_member_id,
    match_reason, name_similarity, id_similarity, request_fingerprint
  ) values (
    v_event.id, v_full_name, v_ieee_id, 'qr', v_selected_status, v_selected_member_id,
    v_selected_reason, v_best_name_similarity, v_best_id_similarity, v_request_fingerprint
  ) returning id into v_submission_id;

  insert into public.attendance (
    event_id, member_id, submission_id, attendee_full_name, attendee_ieee_id
  ) values (
    v_event.id,
    case when v_selected_status = 'auto_confirmed' then v_selected_member_id else null end,
    v_submission_id,
    coalesce(v_full_name, v_ieee_id),
    v_ieee_id
  )
  on conflict (event_id, member_id) do nothing
  returning id into v_attendance_id;

  return query select v_submission_id, v_selected_status, v_attendance_id is not null;
end;
$$;
revoke all on function private.submit_public_attendance_internal(text, text, text, text) from public, anon, authenticated;
grant execute on function private.submit_public_attendance_internal(text, text, text, text) to service_role;

create or replace function public.review_attendance_submission(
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
  submission_row public.attendance_submissions%rowtype;
begin
  if not exists (select 1 from public.officer_accounts officer where officer.id = actor and officer.is_active and officer.role = 'HR') then
    raise exception 'HR authorization required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.events event join public.mandates mandate on mandate.id = event.mandate_id where event.id = review_attendance_submission.event_id and mandate.status = 'active' and event.deleted_at is null) then
    raise exception 'Active event required' using errcode = '42501';
  end if;
  select * into submission_row from public.attendance_submissions submission where submission.id = review_attendance_submission.submission_id and submission.event_id = review_attendance_submission.event_id for update;
  if submission_row.id is null then raise exception 'Submission not found'; end if;
  select * into attendance_row from public.attendance attendance where attendance.submission_id = submission_row.id for update;

  if decision = 'reject' then
    if attendance_row.id is not null and attendance_row.invalidated_at is null then
      update public.attendance set invalidated_at = now(), invalidated_by = actor,
        invalidation_reason = coalesce(nullif(btrim(reason), ''), 'Rejected by HR review') where id = attendance_row.id;
    end if;
    update public.attendance_submissions set match_status = 'rejected', matched_member_id = null,
      match_reason = coalesce(nullif(btrim(reason), ''), 'Rejected by HR review.'), reviewed_at = now(), reviewed_by = actor where id = submission_row.id;
    return 'rejected';
  end if;
  if decision <> 'confirm' then raise exception 'Invalid attendance decision'; end if;

  if attendance_row.id is null then
    insert into public.attendance (event_id, member_id, recorded_by, submission_id, attendee_full_name, attendee_ieee_id)
    values (review_attendance_submission.event_id, review_attendance_submission.member_id, actor, submission_row.id,
      coalesce(submission_row.submitted_full_name, submission_row.submitted_ieee_id), submission_row.submitted_ieee_id);
  else
    update public.attendance set member_id = review_attendance_submission.member_id, recorded_by = actor,
      attendee_full_name = coalesce(submission_row.submitted_full_name, attendance_row.attendee_full_name),
      attendee_ieee_id = submission_row.submitted_ieee_id, confirmed_at = now(), invalidated_at = null,
      invalidated_by = null, invalidation_reason = null where id = attendance_row.id;
  end if;
  update public.attendance_submissions set match_status = 'confirmed', matched_member_id = review_attendance_submission.member_id,
    match_reason = coalesce(nullif(btrim(reason), ''), case when review_attendance_submission.member_id is null then 'Confirmed as guest by HR.' else 'Confirmed or corrected by HR review.' end),
    reviewed_at = now(), reviewed_by = actor where id = submission_row.id;
  return 'confirmed';
end;
$$;
revoke all on function public.review_attendance_submission(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_attendance_submission(uuid, uuid, uuid, text, text) to authenticated;

create function public.correct_attendance_record(
  attendance_id uuid,
  event_id uuid,
  full_name text,
  ieee_id text,
  member_id uuid,
  correction_action text,
  reason text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict error
declare
  actor uuid := auth.uid();
  row_before public.attendance%rowtype;
  clean_name text := nullif(btrim(coalesce(full_name, '')), '');
  clean_id text := nullif(btrim(coalesce(ieee_id, '')), '');
  clean_reason text := nullif(btrim(coalesce(reason, '')), '');
begin
  if not exists (select 1 from public.officer_accounts officer where officer.id = actor and officer.is_active and officer.role = 'HR') then raise exception 'HR authorization required' using errcode = '42501'; end if;
  if correction_action not in ('edit', 'associate', 'disassociate', 'remove', 'restore') or clean_reason is null then raise exception 'A valid correction and reason are required'; end if;
  select attendance.* into row_before from public.attendance attendance
  join public.events event on event.id = attendance.event_id
  join public.mandates mandate on mandate.id = event.mandate_id
  where attendance.id = correct_attendance_record.attendance_id and attendance.event_id = correct_attendance_record.event_id
    and event.deleted_at is null and mandate.status = 'active' for update;
  if row_before.id is null then raise exception 'Attendance record not found'; end if;
  if correction_action not in ('remove', 'restore') and clean_name is null then raise exception 'Attendee name is required'; end if;
  if correct_attendance_record.member_id is not null and not exists (
    select 1 from public.events event join public.mandate_members registration on registration.mandate_id = event.mandate_id
    where event.id = row_before.event_id and registration.member_id = correct_attendance_record.member_id
  ) then raise exception 'Member is not registered in the event mandate' using errcode = '23514'; end if;

  insert into public.attendance_corrections (
    attendance_id, event_id, action, old_full_name, new_full_name, old_ieee_id, new_ieee_id,
    old_member_id, new_member_id, reason, corrected_by
  ) values (
    row_before.id, row_before.event_id, correction_action, row_before.attendee_full_name,
    coalesce(clean_name, row_before.attendee_full_name), row_before.attendee_ieee_id, clean_id,
    row_before.member_id, correct_attendance_record.member_id, clean_reason, actor
  );

  update public.attendance set
    attendee_full_name = coalesce(clean_name, attendee_full_name), attendee_ieee_id = clean_id,
    member_id = correct_attendance_record.member_id, recorded_by = actor,
    invalidated_at = case when correction_action = 'remove' then now() when correction_action = 'restore' then null else invalidated_at end,
    invalidated_by = case when correction_action = 'remove' then actor when correction_action = 'restore' then null else invalidated_by end,
    invalidation_reason = case when correction_action = 'remove' then clean_reason when correction_action = 'restore' then null else invalidation_reason end
  where id = row_before.id;
  return correction_action;
end;
$$;
revoke all on function public.correct_attendance_record(uuid, uuid, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.correct_attendance_record(uuid, uuid, text, text, uuid, text, text) to authenticated;

revoke update (member_id, submission_id, recorded_by, confirmed_at) on public.attendance from authenticated;

comment on table public.attendance_corrections is 'Immutable HR correction history for attendance identity, association, removal, and restoration changes.';
comment on function public.correct_attendance_record(uuid, uuid, text, text, uuid, text, text) is 'HR-only attendance correction boundary. Scoring reconciliation remains trigger-enforced.';
