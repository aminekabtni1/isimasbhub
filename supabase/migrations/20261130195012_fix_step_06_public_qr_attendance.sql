-- Correct Step 06 public attendance without exposing protected tables or
-- requiring a privileged key in the application runtime.
-- Remote migration version: 20261130195012.

create extension if not exists unaccent with schema extensions;
create extension if not exists fuzzystrmatch with schema extensions;

create function private.normalize_attendance_name(value text)
returns text
language sql
stable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        lower(extensions.unaccent(coalesce(value, ''))),
        '[^a-z0-9]+',
        ' ',
        'g'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

create function private.normalize_attendance_ieee_id(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(btrim(coalesce(value, ''))), '[^a-z0-9]+', '', 'g');
$$;

create function private.attendance_similarity(left_value text, right_value text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when left_value = right_value then 1::numeric
    when greatest(length(left_value), length(right_value)) = 0 then 0::numeric
    else 1::numeric - (
      extensions.levenshtein(left_value, right_value)::numeric
      / greatest(length(left_value), length(right_value))::numeric
    )
  end;
$$;

revoke all on function private.normalize_attendance_name(text)
  from public, anon, authenticated, service_role;
revoke all on function private.normalize_attendance_ieee_id(text)
  from public, anon, authenticated, service_role;
revoke all on function private.attendance_similarity(text, text)
  from public, anon, authenticated, service_role;

create function public.get_public_attendance_event(event_token text)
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
    and event_token ~ '^[0-9a-f]{64}$'
  limit 1;
$$;

revoke all on function public.get_public_attendance_event(text)
  from public, authenticated, service_role;
grant execute on function public.get_public_attendance_event(text) to anon;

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
declare
  selected_event record;
  normalized_name text;
  normalized_id text;
  best_member_id uuid;
  best_member_name text;
  best_name_similarity numeric;
  best_id_similarity numeric;
  best_score numeric;
  exact_id boolean := false;
  plausible_count integer := 0;
  selected_member_id uuid;
  selected_status text;
  selected_reason text;
  created_submission_id uuid;
  created_attendance_id uuid;
begin
  if event_token is null or event_token !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_link';
  end if;

  full_name := btrim(coalesce(full_name, ''));
  ieee_id := btrim(coalesce(ieee_id, ''));

  if length(full_name) < 1 or length(full_name) > 200
    or length(ieee_id) < 1 or length(ieee_id) > 64 then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_details';
  end if;

  if request_fingerprint is null or request_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'invalid_request_fingerprint';
  end if;

  select event.id, event.mandate_id, event.attendance_open, mandate.status
  into selected_event
  from public.events as event
  join public.mandates as mandate on mandate.id = event.mandate_id
  where event.public_token = event_token
  limit 1;

  if selected_event.id is null then
    raise exception using errcode = 'P0001', message = 'invalid_attendance_link';
  end if;

  if not selected_event.attendance_open or selected_event.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'attendance_closed';
  end if;

  -- Serialize checks for this event/network/IEEE-ID fingerprint so concurrent
  -- requests cannot bypass the limit. Distinct attendees on one network use
  -- distinct fingerprints and do not consume each other's allowance.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(selected_event.id::text || request_fingerprint, 0)
  );

  if (
    select count(*)
    from public.attendance_submissions as submission
    where submission.event_id = selected_event.id
      and submission.request_fingerprint = request_fingerprint
      and submission.submitted_at >= now() - interval '10 minutes'
  ) >= 5 then
    raise exception using errcode = 'P0001', message = 'rate_limit_exceeded';
  end if;

  normalized_name := private.normalize_attendance_name(full_name);
  normalized_id := private.normalize_attendance_ieee_id(ieee_id);

  select
    member.id,
    member.full_name,
    private.attendance_similarity(
      normalized_name,
      private.normalize_attendance_name(member.full_name)
    ),
    private.attendance_similarity(
      normalized_id,
      private.normalize_attendance_ieee_id(member.ieee_id)
    ),
    private.normalize_attendance_ieee_id(member.ieee_id) = normalized_id
  into
    best_member_id,
    best_member_name,
    best_name_similarity,
    best_id_similarity,
    exact_id
  from public.mandate_members as registration
  join public.members as member on member.id = registration.member_id
  where registration.mandate_id = selected_event.mandate_id
  order by
    (private.normalize_attendance_ieee_id(member.ieee_id) = normalized_id) desc,
    (
      private.attendance_similarity(
        normalized_name,
        private.normalize_attendance_name(member.full_name)
      )
      + private.attendance_similarity(
        normalized_id,
        private.normalize_attendance_ieee_id(member.ieee_id)
      )
    ) desc
  limit 1;

  if best_member_id is null then
    selected_status := 'unmatched';
    selected_reason := 'No sufficiently similar member identity was found.';
  elsif exact_id and best_name_similarity >= 0.85 then
    selected_status := 'auto_confirmed';
    selected_member_id := best_member_id;
    selected_reason := 'Exact IEEE ID and high name similarity.';
  elsif exact_id then
    selected_status := 'pending';
    selected_member_id := best_member_id;
    selected_reason := 'Exact IEEE ID conflicts with the submitted name.';
  elsif best_name_similarity >= 0.85 or best_id_similarity >= 0.75 then
    best_score := best_name_similarity + best_id_similarity;

    select count(*)
    into plausible_count
    from public.mandate_members as registration
    join public.members as member on member.id = registration.member_id
    where registration.mandate_id = selected_event.mandate_id
      and (
        private.attendance_similarity(
          normalized_name,
          private.normalize_attendance_name(member.full_name)
        ) >= 0.85
        or private.attendance_similarity(
          normalized_id,
          private.normalize_attendance_ieee_id(member.ieee_id)
        ) >= 0.75
      )
      and abs(
        (
          private.attendance_similarity(
            normalized_name,
            private.normalize_attendance_name(member.full_name)
          )
          + private.attendance_similarity(
            normalized_id,
            private.normalize_attendance_ieee_id(member.ieee_id)
          )
        ) - best_score
      ) < 0.08;

    selected_status := 'pending';
    selected_member_id := case when plausible_count > 1 then null else best_member_id end;
    selected_reason := case
      when plausible_count > 1 then 'Multiple member identities are similarly plausible.'
      when best_name_similarity >= 0.85 and best_id_similarity >= 0.75
        then 'Similar IEEE ID and high name similarity require HR verification.'
      else 'The submitted name or IEEE ID conflicts with the closest member identity.'
    end;
  else
    selected_status := 'unmatched';
    selected_reason := 'No sufficiently similar member identity was found.';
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
    selected_event.id,
    full_name,
    ieee_id,
    'qr',
    selected_status,
    selected_member_id,
    selected_reason,
    best_name_similarity,
    best_id_similarity,
    request_fingerprint
  )
  returning id into created_submission_id;

  if selected_status = 'auto_confirmed' and selected_member_id is not null then
    insert into public.attendance (event_id, member_id, submission_id)
    values (selected_event.id, selected_member_id, created_submission_id)
    on conflict (event_id, member_id) do nothing
    returning id into created_attendance_id;
  end if;

  return query
  select created_submission_id, selected_status, created_attendance_id is not null;
end;
$$;

revoke all on function public.submit_public_attendance(text, text, text, text)
  from public, authenticated, service_role;
grant execute on function public.submit_public_attendance(text, text, text, text)
  to anon;
