alter table public.funding_opportunities
  drop constraint funding_opportunities_eligible_units_check;

alter table public.funding_opportunities
  add constraint funding_opportunities_eligible_units_check
  check (eligible_units <@ array['SB','CS','CIS','RAS','WIE']::text[]);

create or replace function private.ingest_funding_opportunity(source uuid, payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
  units text[];
  collaboration text[];
  amount numeric;
  recurring boolean;
begin
  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;
  select coalesce(array_agg(value), '{}'::text[]) into units
  from jsonb_array_elements_text(coalesce(payload -> 'eligible_units', '[]'::jsonb));
  select coalesce(array_agg(value), '{}'::text[]) into collaboration
  from jsonb_array_elements_text(coalesce(payload -> 'collaboration_units', '[]'::jsonb));
  amount := nullif(payload ->> 'funding_amount','')::numeric;
  recurring := coalesce((payload ->> 'is_recurring_program')::boolean,false);

  insert into public.funding_opportunities(
    source_id,title,description,funding_organization,eligible_units,collaboration_units,
    funding_amount,currency,application_opens_on,application_deadline,
    eligibility_requirements,official_announcement_url,official_application_url,status,
    unique_identifier,is_recurring_program,program_identifier,cycle_identifier,
    last_verified_at,raw_metadata,source_evidence
  ) values (
    source,btrim(payload ->> 'title'),btrim(payload ->> 'description'),
    btrim(payload ->> 'funding_organization'),units,collaboration,amount,
    nullif(payload ->> 'currency',''),nullif(payload ->> 'application_opens_on','')::date,
    nullif(payload ->> 'application_deadline','')::date,
    nullif(payload ->> 'eligibility_requirements',''),payload ->> 'official_announcement_url',
    nullif(payload ->> 'official_application_url',''),
    coalesce(nullif(payload ->> 'status',''),'discovered'),payload ->> 'unique_identifier',
    recurring,nullif(payload ->> 'program_identifier',''),nullif(payload ->> 'cycle_identifier',''),
    now(),coalesce(payload -> 'raw_metadata','{}'::jsonb),
    coalesce(payload -> 'source_evidence','[]'::jsonb)
  )
  on conflict(unique_identifier) do update set
    title=excluded.title,description=excluded.description,
    funding_organization=excluded.funding_organization,eligible_units=excluded.eligible_units,
    collaboration_units=excluded.collaboration_units,funding_amount=excluded.funding_amount,
    currency=excluded.currency,application_opens_on=excluded.application_opens_on,
    application_deadline=excluded.application_deadline,
    eligibility_requirements=excluded.eligibility_requirements,
    official_announcement_url=excluded.official_announcement_url,
    official_application_url=excluded.official_application_url,status=excluded.status,
    is_recurring_program=excluded.is_recurring_program,
    program_identifier=excluded.program_identifier,cycle_identifier=excluded.cycle_identifier,
    last_verified_at=now(),raw_metadata=excluded.raw_metadata,
    source_evidence=excluded.source_evidence
  returning id into result;
  return result;
end $$;

update public.funding_sources
set relevant_units = array['SB']::text[],
    accessibility_notes = 'Official SPS Chapter Resources page. ISIMA has no SPS Chapter; extracted programs are potential SB collaboration opportunities only.',
    updated_at = now()
where official_url = 'https://signalprocessingsociety.org/community-involvement/chapter-resources';

update public.funding_opportunities
set status = 'archived',
    raw_metadata = raw_metadata || jsonb_build_object(
      'archived_reason', 'superseded by separate verified SPS Speaker Expenses and Student Branch Chapter Support programs'
    ),
    updated_at = now()
where funding_organization = 'IEEE Signal Processing Society'
  and title = 'Chapter and Student Branch Chapter Funding'
  and status <> 'archived';

insert into public.funding_opportunities(
  source_id,title,description,funding_organization,eligible_units,collaboration_units,
  funding_amount,currency,eligibility_requirements,official_announcement_url,
  official_application_url,status,unique_identifier,is_recurring_program,
  program_identifier,cycle_identifier,raw_metadata,source_evidence,last_seen_at,
  requires_manual_verification
)
select s.id,v.title,v.description,'IEEE Signal Processing Society','{}'::text[],array['SB']::text[],
  v.amount,'USD',v.eligibility,'https://signalprocessingsociety.org/community-involvement/chapter-resources',
  v.application_url,'unverified',v.identifier,true,v.program_identifier,'recurring',
  jsonb_build_object('extractor','ieee-sps-chapter-funding-v1','verification','source_evidence','conditions','Available only through an SPS Chapter or SPS Student Branch Chapter; ISIMA has no SPS chapter.'),
  jsonb_build_array(jsonb_build_object('url','https://signalprocessingsociety.org/community-involvement/chapter-resources','excerpt',v.evidence,'fields',v.evidence_fields)),
  now(),true
from public.funding_sources s
cross join (values
  ('Speaker Expenses','The Society provides an allotment up to $3,500 per SPS Chapter and SPS Student Branch Chapters annually for pre-approved speaker expenses.',3500::numeric,'SPS Chapters and SPS Student Branch Chapters scheduling pre-approved Society-appointed or invited speakers.',null::text,'ieee-sps-speaker-expenses|recurring','ieee-sps-speaker-expenses','Speaker Expenses: up to $3,500 annually for SPS Chapters and SPS Student Branch Chapters.',jsonb_build_array('title','description','funding_amount','eligible_units')),
  ('Student Branch Chapter Support','Student Branch Chapters are eligible for $500 annually for invited speakers, career development activities, social functions and similar activities.',500::numeric,'IEEE Signal Processing Society Student Branch Chapters.','https://app.smartsheet.com/b/form/7b10c64ace744504b37e3379e237a408','ieee-sps-student-branch-chapter-support|recurring','ieee-sps-student-branch-chapter-support','Student Branch Chapter Support: $500 annually; requests use the official SBC Funding Request form.',jsonb_build_array('title','description','funding_amount','eligible_units','official_application_url'))
) as v(title,description,amount,eligibility,application_url,identifier,program_identifier,evidence,evidence_fields)
where s.official_url = 'https://signalprocessingsociety.org/community-involvement/chapter-resources'
on conflict(unique_identifier) do update set
  title=excluded.title,description=excluded.description,eligible_units=excluded.eligible_units,
  collaboration_units=excluded.collaboration_units,funding_amount=excluded.funding_amount,
  currency=excluded.currency,eligibility_requirements=excluded.eligibility_requirements,
  official_announcement_url=excluded.official_announcement_url,
  official_application_url=excluded.official_application_url,status=excluded.status,
  is_recurring_program=excluded.is_recurring_program,
  program_identifier=excluded.program_identifier,cycle_identifier=excluded.cycle_identifier,
  raw_metadata=excluded.raw_metadata,source_evidence=excluded.source_evidence,
  last_verified_at=now(),last_seen_at=now(),stale_since=null,
  requires_manual_verification=true,updated_at=now();
