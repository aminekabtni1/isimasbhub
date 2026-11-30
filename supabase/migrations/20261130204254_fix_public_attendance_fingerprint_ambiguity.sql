-- Preserve the public RPC contract while preventing PL/pgSQL variables and
-- table columns from sharing ambiguous names. All input parameters are copied
-- into v_* locals before any SQL statement is evaluated.

create or replace function public.submit_public_attendance(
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
  v_full_name text := btrim(coalesce(full_name, ''));
  v_ieee_id text := btrim(coalesce(ieee_id, ''));
  v_request_fingerprint text := request_fingerprint;
  v_selected_event record;
  v_normalized_name text;
  v_normalized_id text;
  v_best_member_id uuid;
  v_best_name_similarity numeric;
  v_best_id_similarity numeric;
  v_best_score numeric;
  v_exact_id boolean := false;
  v_plausible_count integer := 0;
  v_selected_member_id uuid;
  v_selected_status text;
  v_selected_reason text;
  v_created_submission_id uuid;
  v_created_attendance_id uuid;
begin
  if v_event_token is null or v_event_token !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_link';
  end if;

  if length(v_full_name) < 1 or length(v_full_name) > 200
    or length(v_ieee_id) < 1 or length(v_ieee_id) > 64 then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_details';
  end if;

  if v_request_fingerprint is null
    or v_request_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'invalid_request_fingerprint';
  end if;

  select event.id, event.mandate_id, event.attendance_open, mandate.status
  into v_selected_event
  from public.events as event
  join public.mandates as mandate on mandate.id = event.mandate_id
  where event.public_token = v_event_token
  limit 1;

  if v_selected_event.id is null then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_link';
  end if;

  if not v_selected_event.attendance_open
    or v_selected_event.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'attendance_closed';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_selected_event.id::text || v_request_fingerprint,
      0
    )
  );

  if (
    select count(*)
    from public.attendance_submissions as submission
    where submission.event_id = v_selected_event.id
      and submission.request_fingerprint = v_request_fingerprint
      and submission.submitted_at >= now() - interval '10 minutes'
  ) >= 5 then
    raise exception using errcode = 'P0001', message = 'rate_limit_exceeded';
  end if;

  v_normalized_name := private.normalize_attendance_name(v_full_name);
  v_normalized_id := private.normalize_attendance_ieee_id(v_ieee_id);

  select
    member.id,
    private.attendance_similarity(
      v_normalized_name,
      private.normalize_attendance_name(member.full_name)
    ),
    private.attendance_similarity(
      v_normalized_id,
      private.normalize_attendance_ieee_id(member.ieee_id)
    ),
    private.normalize_attendance_ieee_id(member.ieee_id) = v_normalized_id
  into
    v_best_member_id,
    v_best_name_similarity,
    v_best_id_similarity,
    v_exact_id
  from public.mandate_members as registration
  join public.members as member on member.id = registration.member_id
  where registration.mandate_id = v_selected_event.mandate_id
  order by
    (private.normalize_attendance_ieee_id(member.ieee_id) = v_normalized_id) desc,
    (
      private.attendance_similarity(
        v_normalized_name,
        private.normalize_attendance_name(member.full_name)
      )
      + private.attendance_similarity(
        v_normalized_id,
        private.normalize_attendance_ieee_id(member.ieee_id)
      )
    ) desc
  limit 1;

  if v_best_member_id is null then
    v_selected_status := 'unmatched';
    v_selected_reason := 'No sufficiently similar member identity was found.';
  elsif v_exact_id and v_best_name_similarity >= 0.85 then
    v_selected_status := 'auto_confirmed';
    v_selected_member_id := v_best_member_id;
    v_selected_reason := 'Exact IEEE ID and high name similarity.';
  elsif v_exact_id then
    v_selected_status := 'pending';
    v_selected_member_id := v_best_member_id;
    v_selected_reason := 'Exact IEEE ID conflicts with the submitted name.';
  elsif v_best_name_similarity >= 0.85 or v_best_id_similarity >= 0.75 then
    v_best_score := v_best_name_similarity + v_best_id_similarity;

    select count(*)
    into v_plausible_count
    from public.mandate_members as registration
    join public.members as member on member.id = registration.member_id
    where registration.mandate_id = v_selected_event.mandate_id
      and (
        private.attendance_similarity(
          v_normalized_name,
          private.normalize_attendance_name(member.full_name)
        ) >= 0.85
        or private.attendance_similarity(
          v_normalized_id,
          private.normalize_attendance_ieee_id(member.ieee_id)
        ) >= 0.75
      )
      and abs(
        (
          private.attendance_similarity(
            v_normalized_name,
            private.normalize_attendance_name(member.full_name)
          )
          + private.attendance_similarity(
            v_normalized_id,
            private.normalize_attendance_ieee_id(member.ieee_id)
          )
        ) - v_best_score
      ) < 0.08;

    v_selected_status := 'pending';
    v_selected_member_id := case
      when v_plausible_count > 1 then null
      else v_best_member_id
    end;
    v_selected_reason := case
      when v_plausible_count > 1
        then 'Multiple member identities are similarly plausible.'
      when v_best_name_similarity >= 0.85 and v_best_id_similarity >= 0.75
        then 'Similar IEEE ID and high name similarity require HR verification.'
      else 'The submitted name or IEEE ID conflicts with the closest member identity.'
    end;
  else
    v_selected_status := 'unmatched';
    v_selected_reason := 'No sufficiently similar member identity was found.';
  end if;

  insert into public.attendance_submissions (
    event_id,
    submitted_full_name,
    submitted_ieee_id,
    source,
    match_status,
    matched_member_id,
    match_reason,
    name_similarity,
    id_similarity,
    request_fingerprint
  ) values (
    v_selected_event.id,
    v_full_name,
    v_ieee_id,
    'qr',
    v_selected_status,
    v_selected_member_id,
    v_selected_reason,
    v_best_name_similarity,
    v_best_id_similarity,
    v_request_fingerprint
  )
  returning id into v_created_submission_id;

  if v_selected_status = 'auto_confirmed'
    and v_selected_member_id is not null then
    insert into public.attendance (event_id, member_id, submission_id)
    values (
      v_selected_event.id,
      v_selected_member_id,
      v_created_submission_id
    )
    on conflict (event_id, member_id) do nothing
    returning id into v_created_attendance_id;
  end if;

  return query
  select
    v_created_submission_id,
    v_selected_status,
    v_created_attendance_id is not null;
end;
$$;

revoke all on function public.submit_public_attendance(text, text, text, text)
  from public, authenticated, service_role;
grant execute on function public.submit_public_attendance(text, text, text, text)
  to anon;
