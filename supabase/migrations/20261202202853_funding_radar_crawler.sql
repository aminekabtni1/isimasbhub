alter table public.funding_sources
  add column crawler_config jsonb not null default '{}'::jsonb check (jsonb_typeof(crawler_config) = 'object'),
  add column last_checked_at timestamptz,
  add column last_check_error text;

alter table public.funding_opportunities
  add column source_evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(source_evidence) = 'array');

create or replace function private.ingest_funding_opportunity(source uuid, payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
  units text[];
  amount numeric;
  recurring boolean;
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;

  if not exists (select 1 from public.funding_sources where id = source and enabled) then
    raise exception 'enabled_source_required' using errcode = '22023';
  end if;

  select array_agg(distinct value order by value) into units
  from jsonb_array_elements_text(payload -> 'eligible_units');
  amount := nullif(payload ->> 'funding_amount', '')::numeric;
  recurring := coalesce((payload ->> 'is_recurring_program')::boolean, false);

  insert into public.funding_opportunities (
    source_id, title, description, funding_organization, eligible_units,
    funding_amount, currency, application_opens_on, application_deadline,
    eligibility_requirements, official_announcement_url, official_application_url,
    status, unique_identifier, is_recurring_program, program_identifier,
    cycle_identifier, last_verified_at, raw_metadata, source_evidence
  ) values (
    source, btrim(payload ->> 'title'), btrim(payload ->> 'description'),
    btrim(payload ->> 'funding_organization'), units, amount,
    nullif(payload ->> 'currency', ''), nullif(payload ->> 'application_opens_on', '')::date,
    nullif(payload ->> 'application_deadline', '')::date,
    nullif(payload ->> 'eligibility_requirements', ''), payload ->> 'official_announcement_url',
    nullif(payload ->> 'official_application_url', ''),
    coalesce(nullif(payload ->> 'status', ''), 'unverified'), payload ->> 'unique_identifier',
    recurring, nullif(payload ->> 'program_identifier', ''),
    nullif(payload ->> 'cycle_identifier', ''), now(),
    coalesce(payload -> 'raw_metadata', '{}'::jsonb),
    coalesce(payload -> 'source_evidence', '[]'::jsonb)
  )
  on conflict (unique_identifier) do update set
    title = excluded.title,
    description = excluded.description,
    funding_organization = excluded.funding_organization,
    eligible_units = excluded.eligible_units,
    funding_amount = excluded.funding_amount,
    currency = excluded.currency,
    application_opens_on = excluded.application_opens_on,
    application_deadline = excluded.application_deadline,
    eligibility_requirements = excluded.eligibility_requirements,
    official_announcement_url = excluded.official_announcement_url,
    official_application_url = excluded.official_application_url,
    status = excluded.status,
    is_recurring_program = excluded.is_recurring_program,
    program_identifier = excluded.program_identifier,
    cycle_identifier = excluded.cycle_identifier,
    last_verified_at = now(),
    raw_metadata = public.funding_opportunities.raw_metadata || excluded.raw_metadata,
    source_evidence = (
      select coalesce(jsonb_agg(distinct evidence), '[]'::jsonb)
      from jsonb_array_elements(public.funding_opportunities.source_evidence || excluded.source_evidence) evidence
    )
  returning id into result;

  return result;
end $$;

revoke all on function private.ingest_funding_opportunity(uuid, jsonb) from public, anon, authenticated;
grant execute on function private.ingest_funding_opportunity(uuid, jsonb) to service_role;

create or replace function private.record_funding_source_check(
  source uuid,
  check_status text,
  check_error text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;
  if check_status not in ('success', 'failed', 'blocked', 'manual_only') then
    raise exception 'invalid_check_status' using errcode = '22023';
  end if;
  update public.funding_sources set
    last_checked_at = now(),
    last_check_status = check_status,
    last_check_error = case when check_status = 'success' then null else left(check_error, 1000) end,
    last_successful_check = case when check_status = 'success' then now() else last_successful_check end
  where id = source;
end $$;

revoke all on function private.record_funding_source_check(uuid, text, text) from public, anon, authenticated;
grant execute on function private.record_funding_source_check(uuid, text, text) to service_role;

insert into public.funding_sources
  (name, official_url, funding_organization, relevant_units, source_type, enabled,
   monitoring_mode, accessibility_notes, verified_at, last_check_status, crawler_config)
values
  ('IEEE Robotics and Automation Society Chapter Support',
   'https://www.ieee-ras.org/ras-chapters/support-for-chapters/',
   'IEEE Robotics and Automation Society', array['RAS','SB'], 'website', true,
   'automated', 'Public official page with stable grant headings, eligibility, amounts and annual deadlines.',
   now(), 'never_checked', '{"adapter":"html","max_pages":2,"follow_patterns":["grant","funding","proposal"]}'),
  ('IEEE Computational Intelligence Society',
   'https://cis.ieee.org/',
   'IEEE Computational Intelligence Society', array['CIS','SB'], 'website', true,
   'manual', 'Official chapter hub; no reliable public funding-only feed or stable grant page was verified.',
   now(), 'manual_only', '{}'),
  ('IEEE Tunisia Section', 'https://ieee.tn/', 'IEEE Tunisia Section',
   array['SB','CS','CIS','RAS','WIE'], 'website', true, 'manual',
   'The official root domain denies automated crawlers through robots.txt; monitor manually.',
   now(), 'manual_only', '{}'),
  ('IEEE Region 8 Student Activities', 'https://ieeer8.org/category/student-activities/',
   'IEEE Region 8 Student Activities Committee', array['SB','CS','CIS','RAS','WIE'],
   'website', true, 'automated', 'Public official category index; crawl is bounded to funding-related links.',
   now(), 'never_checked', '{"adapter":"html","max_pages":3,"follow_patterns":["fund","grant","proposal","student-branch"]}'),
  ('IEEE PES Member-Driven Initiatives',
   'https://ieee-pes.org/membership-overview/member-driven-initiatives/', 'IEEE Power and Energy Society',
   array['SB'], 'website', true, 'automated',
   'Verified official public funding program for PES members, Chapters, Student Branch Chapters and IEEE organizational units.',
   now(), 'never_checked', '{"adapter":"html","max_pages":2,"follow_patterns":["fund","initiative","apply"]}'),
  ('IEEE Power Electronics Society Student Branch Chapter Support',
   'https://www.ieee-pels.org/membership/student-branch-chapters/', 'IEEE Power Electronics Society',
   array['SB'], 'website', true, 'automated',
   'Verified official page describing start-up and annual operational funding for Student Branch Chapters.',
   now(), 'never_checked', '{"adapter":"html","max_pages":2,"follow_patterns":["fund","application"]}'),
  ('IEEE Signal Processing Society Chapter Resources',
   'https://signalprocessingsociety.org/community-involvement/chapter-resources',
   'IEEE Signal Processing Society', array['SB'], 'website', true, 'automated',
   'Verified official page with annual Student Branch Chapter support, growth rewards and request links.',
   now(), 'never_checked', '{"adapter":"html","max_pages":2,"follow_patterns":["fund","request"]}'),
  ('IEEE Region 3 Funding Sources',
   'https://kb.ieee.org/r3/knowledge-base-2/funding-sources/', 'IEEE Region 3',
   array['SB','CS','CIS','RAS','WIE'], 'website', true, 'manual',
   'Verified official cross-program funding index; Region 3 eligibility may not extend to Tunisia and must be checked manually.',
   now(), 'manual_only', '{}')
on conflict (official_url) do update set
  name = excluded.name,
  funding_organization = excluded.funding_organization,
  relevant_units = excluded.relevant_units,
  source_type = excluded.source_type,
  enabled = excluded.enabled,
  monitoring_mode = excluded.monitoring_mode,
  accessibility_notes = excluded.accessibility_notes,
  verified_at = excluded.verified_at,
  crawler_config = excluded.crawler_config;

update public.funding_sources set
  monitoring_mode = 'automated',
  last_check_status = case when last_check_status = 'manual_only' then 'never_checked' else last_check_status end,
  crawler_config = jsonb_build_object('adapter', 'html', 'max_pages', 3,
    'follow_patterns', jsonb_build_array('fund', 'grant', 'proposal', 'apply', 'opportunit')),
  accessibility_notes = accessibility_notes || ' Bounded automated HTML monitoring is enabled; application portals remain out of scope.'
where name in (
  'IEEE Student Branch Resources', 'IEEE SPAx Funding', 'IEEE WIE Affinity Group Funding',
  'EPICS in IEEE', 'IEEE TryEngineering STEM Grants',
  'IEEE Humanitarian Technologies Tech4Good', 'IEEE SIGHT Opportunities',
  'IEEE Communications Society Chapter Funding', 'IEEE Computer Society Chapter Grants'
);

comment on column public.funding_sources.crawler_config is 'Extensible server-side crawler adapter configuration; never interpreted by clients as authorization.';
comment on column public.funding_opportunities.source_evidence is 'Verbatim, bounded evidence snippets and source URLs supporting extracted fields.';
