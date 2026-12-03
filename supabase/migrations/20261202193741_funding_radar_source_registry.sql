create table public.funding_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name=btrim(name) and name<>''),
  official_url text not null unique check (official_url ~ '^https://'),
  funding_organization text not null check (funding_organization=btrim(funding_organization) and funding_organization<>''),
  relevant_units text[] not null default array['SB']::text[] check (cardinality(relevant_units)>0 and relevant_units <@ array['SB','CS','CIS','RAS','WIE']::text[]),
  source_type text not null check (source_type in ('website','rss','announcement_platform')),
  enabled boolean not null default true,
  monitoring_mode text not null default 'manual' check (monitoring_mode in ('automated','manual')),
  accessibility_notes text,
  verified_at timestamptz not null,
  last_successful_check timestamptz,
  last_check_status text not null default 'never_checked' check (last_check_status in ('never_checked','success','failed','blocked','manual_only')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.funding_opportunities (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.funding_sources(id) on delete restrict,
  title text not null check (title=btrim(title) and title<>''),
  description text not null check (description=btrim(description) and description<>''),
  funding_organization text not null check (funding_organization=btrim(funding_organization) and funding_organization<>''),
  eligible_units text[] not null check (cardinality(eligible_units)>0 and eligible_units <@ array['SB','CS','CIS','RAS','WIE']::text[]),
  funding_amount numeric(14,2) check (funding_amount is null or funding_amount>=0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  application_opens_on date,
  application_deadline date,
  eligibility_requirements text,
  official_announcement_url text not null check (official_announcement_url ~ '^https://'),
  official_application_url text check (official_application_url is null or official_application_url ~ '^https://'),
  discovered_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now(),
  status text not null default 'discovered' check (status in ('discovered','upcoming','open','closed','archived','unverified')),
  unique_identifier text not null unique check (unique_identifier=btrim(unique_identifier) and unique_identifier<>''),
  is_recurring_program boolean not null default false,
  program_identifier text,
  cycle_identifier text,
  raw_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(raw_metadata)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (funding_amount is null or currency is not null),
  check (application_opens_on is null or application_deadline is null or application_opens_on<=application_deadline),
  check (not is_recurring_program or nullif(btrim(program_identifier),'') is not null)
);

create index funding_sources_enabled_idx on public.funding_sources(enabled,monitoring_mode) where enabled;
create index funding_sources_units_idx on public.funding_sources using gin(relevant_units);
create index funding_opportunities_source_idx on public.funding_opportunities(source_id);
create index funding_opportunities_status_deadline_idx on public.funding_opportunities(status,application_deadline) where status in ('discovered','upcoming','open');
create index funding_opportunities_units_idx on public.funding_opportunities using gin(eligible_units);
create index funding_opportunities_program_idx on public.funding_opportunities(program_identifier,cycle_identifier) where is_recurring_program;
create trigger funding_sources_set_updated_at before update on public.funding_sources for each row execute function private.set_updated_at();
create trigger funding_opportunities_set_updated_at before update on public.funding_opportunities for each row execute function private.set_updated_at();

alter table public.funding_sources enable row level security;
alter table public.funding_opportunities enable row level security;
revoke all on public.funding_sources,public.funding_opportunities from public,anon,authenticated;
grant select,insert,update,delete on public.funding_sources to authenticated;
grant select on public.funding_opportunities to authenticated;

create policy funding_sources_admin_manage on public.funding_sources for all to authenticated
using (exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='ADMIN'))
with check (exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='ADMIN'));
create policy funding_sources_executive_read on public.funding_sources for select to authenticated
using (exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='EXECUTIVE'));
create policy funding_opportunities_executive_read on public.funding_opportunities for select to authenticated
using (exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='EXECUTIVE'));

create function private.ingest_funding_opportunity(source uuid,payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; units text[]; amount numeric; recurring boolean;
begin
  if current_user not in ('service_role','postgres','supabase_admin') then raise exception 'server_role_required' using errcode='42501'; end if;
  select array_agg(value) into units from jsonb_array_elements_text(payload->'eligible_units');
  amount:=nullif(payload->>'funding_amount','')::numeric; recurring:=coalesce((payload->>'is_recurring_program')::boolean,false);
  insert into public.funding_opportunities(source_id,title,description,funding_organization,eligible_units,funding_amount,currency,application_opens_on,application_deadline,eligibility_requirements,official_announcement_url,official_application_url,status,unique_identifier,is_recurring_program,program_identifier,cycle_identifier,last_verified_at,raw_metadata)
  values(source,btrim(payload->>'title'),btrim(payload->>'description'),btrim(payload->>'funding_organization'),units,amount,nullif(payload->>'currency',''),nullif(payload->>'application_opens_on','')::date,nullif(payload->>'application_deadline','')::date,nullif(payload->>'eligibility_requirements',''),payload->>'official_announcement_url',nullif(payload->>'official_application_url',''),coalesce(nullif(payload->>'status',''),'discovered'),payload->>'unique_identifier',recurring,nullif(payload->>'program_identifier',''),nullif(payload->>'cycle_identifier',''),now(),coalesce(payload->'raw_metadata','{}'::jsonb))
  on conflict(unique_identifier) do update set title=excluded.title,description=excluded.description,funding_organization=excluded.funding_organization,eligible_units=excluded.eligible_units,funding_amount=excluded.funding_amount,currency=excluded.currency,application_opens_on=excluded.application_opens_on,application_deadline=excluded.application_deadline,eligibility_requirements=excluded.eligibility_requirements,official_announcement_url=excluded.official_announcement_url,official_application_url=excluded.official_application_url,status=excluded.status,is_recurring_program=excluded.is_recurring_program,program_identifier=excluded.program_identifier,cycle_identifier=excluded.cycle_identifier,last_verified_at=now(),raw_metadata=excluded.raw_metadata
  returning id into result;
  return result;
end $$;
revoke all on function private.ingest_funding_opportunity(uuid,jsonb) from public,anon,authenticated;
grant execute on function private.ingest_funding_opportunity(uuid,jsonb) to service_role;

insert into public.funding_sources(name,official_url,funding_organization,relevant_units,source_type,monitoring_mode,accessibility_notes,verified_at,last_check_status) values
('IEEE Student Branch Resources','https://students.ieee.org/student-branch-resources-2/','IEEE Member and Geographic Activities',array['SB','CS','CIS','RAS','WIE'],'website','manual','Curated funding hub; rendered webpage with no official RSS feed identified.',now(),'manual_only'),
('IEEE Student Opportunities','https://students.ieee.org/student-opportunities/','IEEE Member and Geographic Activities',array['SB','CS','CIS','RAS','WIE'],'website','manual','Search-driven opportunity directory; results may change dynamically.',now(),'manual_only'),
('IEEE SAC Programs','https://students.ieee.org/student-activities-committee-programs/','IEEE MGA Student Activities Committee',array['SB'],'website','manual','Program index; individual applications may use separate portals.',now(),'manual_only'),
('IEEE SPAx Funding','https://students.ieee.org/student-opportunities/professional-awareness/','IEEE Student Professional Awareness Committee',array['SB'],'website','manual','Application state and cycle dates are embedded in the webpage.',now(),'manual_only'),
('IEEE Life Member Funding for Student Activities','https://students.ieee.org/life-member-funding-for-student-activities/','IEEE Life Members Committee',array['SB'],'website','manual','Application is coordinated by regional representatives and email.',now(),'manual_only'),
('IEEE Region 8 SAC Funding Announcements','https://enotice.vtools.ieee.org/public/206958','IEEE Region 8 Student Activities Committee',array['SB','CS','CIS','RAS','WIE'],'announcement_platform','manual','Verified public vTools eNotice; no stable official funding-only feed was identified.',now(),'manual_only'),
('IEEE vTools eNotice Funding Announcements','https://enotice.vtools.ieee.org/','IEEE vTools',array['SB','CS','CIS','RAS','WIE'],'announcement_platform','manual','Public notices are individually accessible, but the root platform/search may require interactive access and has no verified funding RSS feed.',now(),'manual_only'),
('IEEE WIE Affinity Group Funding','https://wie.ieee.org/affinity-groups/funding/','IEEE Women in Engineering',array['WIE','SB'],'website','manual','Official funding guidance; application forms may be external or member-facing.',now(),'manual_only'),
('IEEE Young Professionals Event Funding','https://yp.ieee.org/playbook/secure-funding/','IEEE Young Professionals',array['SB'],'website','manual','Program guidance page covering STEP and local-activity funding.',now(),'manual_only'),
('EPICS in IEEE','https://epics.ieee.org/','EPICS in IEEE and IEEE Foundation',array['SB','CS','CIS','RAS','WIE'],'website','manual','Calls and application links vary by cycle; applications use the Foundant platform.',now(),'manual_only'),
('IEEE TryEngineering STEM Grants','https://tryengineering.org/stem-grants/','IEEE Educational Activities and IEEE Foundation',array['SB','CS','CIS','RAS','WIE'],'website','manual','Official cycle page with changing sponsor-specific funding levels and dates.',now(),'manual_only'),
('IEEE Humanitarian Technologies Tech4Good','https://ieeeht.org/programs/tech4good/','IEEE Humanitarian Technologies',array['SB','CS','CIS','RAS','WIE'],'website','manual','Funding calls are linked from a dynamic program page; some applications use a separate grant platform.',now(),'manual_only'),
('IEEE SIGHT Opportunities','https://sight.ieee.org/','IEEE SIGHT',array['SB','CS','CIS','RAS','WIE'],'website','manual','Homepage publishes funding and activity initiatives; no official RSS feed was verified.',now(),'manual_only'),
('IEEE-HKN Chapter Support Grants','https://hkn.ieee.org/chapter-operations','IEEE Eta Kappa Nu',array['SB'],'website','manual','Rolling chapter-support grant link is within the chapter operations page.',now(),'manual_only'),
('IEEE Communications Society Chapter Funding','https://www.comsoc.org/engagement-community/chapters/chapter-resources/chapter-funding','IEEE Communications Society',array['SB'],'website','manual','Includes professional and Student Branch Chapter cycles; application links change by year.',now(),'manual_only'),
('IEEE Computer Society Chapter Grants','https://www.computer.org/communities/professional-chapters/resources','IEEE Computer Society',array['CS','SB'],'website','manual','Chapter grant cycle and application availability change annually.',now(),'manual_only'),
('IEEE Systems Man and Cybernetics Society Grants','https://enotice.vtools.ieee.org/public/195560','IEEE Systems, Man, and Cybernetics Society',array['CIS','SB'],'announcement_platform','manual','Verified official public announcement for recurring chapter start-up and initiative grants; future cycles require manual discovery.',now(),'manual_only');

comment on table public.funding_sources is 'Mandate-independent registry of verified official IEEE funding discovery sources.';
comment on table public.funding_opportunities is 'Mandate-independent funding opportunity cycles discovered from registered official IEEE sources.';
