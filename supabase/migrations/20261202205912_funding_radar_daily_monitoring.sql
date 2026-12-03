create table public.funding_crawl_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  lease_expires_at timestamptz not null,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  trigger_type text not null check (trigger_type in ('cron','manual')),
  status text not null default 'running' check (status in ('running','success','partial','failed','interrupted')),
  sources_checked integer not null default 0 check (sources_checked >= 0),
  sources_succeeded integer not null default 0 check (sources_succeeded >= 0),
  sources_failed integer not null default 0 check (sources_failed >= 0),
  opportunities_discovered integer not null default 0 check (opportunities_discovered >= 0),
  opportunities_created integer not null default 0 check (opportunities_created >= 0),
  opportunities_updated integer not null default 0 check (opportunities_updated >= 0),
  duplicate_opportunities_skipped integer not null default 0 check (duplicate_opportunities_skipped >= 0),
  error_details text check (error_details is null or length(error_details) <= 2000),
  created_at timestamptz not null default now(),
  check ((status = 'running' and completed_at is null) or (status <> 'running' and completed_at is not null))
);

create unique index funding_crawl_runs_one_running_idx
  on public.funding_crawl_runs ((true)) where status = 'running';
create index funding_crawl_runs_started_at_idx on public.funding_crawl_runs (started_at desc);

alter table public.funding_opportunities
  add column content_fingerprint text,
  add column last_seen_at timestamptz,
  add column stale_since timestamptz,
  add column requires_manual_verification boolean not null default false,
  add column collaboration_units text[] not null default '{}'::text[]
    check (collaboration_units <@ array['SB','CS','CIS','RAS','WIE']::text[]);

update public.funding_opportunities
set last_seen_at = last_verified_at,
    requires_manual_verification = (status = 'unverified');

create index funding_opportunities_stale_idx
  on public.funding_opportunities (stale_since)
  where requires_manual_verification;

alter table public.funding_crawl_runs enable row level security;
revoke all on public.funding_crawl_runs from public, anon, authenticated;
grant select on public.funding_crawl_runs to authenticated;

create policy funding_crawl_runs_admin_executive_read on public.funding_crawl_runs
for select to authenticated using (
  exists (
    select 1 from public.officer_accounts o
    where o.id = (select auth.uid()) and o.is_active and o.role in ('ADMIN','EXECUTIVE')
  )
);

create or replace function public.begin_funding_crawl_run_server(
  run_trigger text,
  lease_seconds integer default 120
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  active_id uuid;
begin
  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;
  if run_trigger not in ('cron','manual') or lease_seconds < 30 or lease_seconds > 600 then
    raise exception 'invalid_run_parameters' using errcode = '22023';
  end if;

  update public.funding_crawl_runs
  set status = 'interrupted',
      completed_at = now(),
      duration_ms = greatest(0, floor(extract(epoch from (now() - started_at)) * 1000)::integer),
      error_details = 'Execution lease expired before completion.'
  where status = 'running' and lease_expires_at <= now();

  begin
    insert into public.funding_crawl_runs(trigger_type, lease_expires_at)
    values (run_trigger, now() + make_interval(secs => lease_seconds))
    returning id into new_id;
    return jsonb_build_object('acquired', true, 'run_id', new_id);
  exception when unique_violation then
    select id into active_id from public.funding_crawl_runs where status = 'running' limit 1;
    return jsonb_build_object('acquired', false, 'run_id', active_id);
  end;
end $$;

create or replace function public.finish_funding_crawl_run_server(
  run_id uuid,
  final_status text,
  metrics jsonb,
  sanitized_error text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;
  if final_status not in ('success','partial','failed') then
    raise exception 'invalid_final_status' using errcode = '22023';
  end if;

  update public.funding_crawl_runs set
    status = final_status,
    completed_at = now(),
    duration_ms = greatest(0, floor(extract(epoch from (now() - started_at)) * 1000)::integer),
    sources_checked = coalesce((metrics ->> 'sources_checked')::integer, 0),
    sources_succeeded = coalesce((metrics ->> 'sources_succeeded')::integer, 0),
    sources_failed = coalesce((metrics ->> 'sources_failed')::integer, 0),
    opportunities_discovered = coalesce((metrics ->> 'opportunities_discovered')::integer, 0),
    opportunities_created = coalesce((metrics ->> 'opportunities_created')::integer, 0),
    opportunities_updated = coalesce((metrics ->> 'opportunities_updated')::integer, 0),
    duplicate_opportunities_skipped = coalesce((metrics ->> 'duplicate_opportunities_skipped')::integer, 0),
    error_details = nullif(left(regexp_replace(coalesce(sanitized_error,''), '[[:cntrl:]]', ' ', 'g'), 2000), '')
  where id = run_id and status = 'running';

  if not found then raise exception 'active_run_not_found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.ingest_funding_opportunity_server_v2(source uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result_id uuid;
  existing_id uuid;
  existing_fingerprint text;
  fingerprint text;
  outcome text;
begin
  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;
  fingerprint := md5((payload - 'source_evidence' - 'raw_metadata')::text);
  select id, content_fingerprint into existing_id, existing_fingerprint
  from public.funding_opportunities where unique_identifier = payload ->> 'unique_identifier';

  result_id := private.ingest_funding_opportunity(source, payload);
  outcome := case when existing_id is null then 'created'
                  when existing_fingerprint = fingerprint then 'duplicate'
                  else 'updated' end;
  update public.funding_opportunities set
    content_fingerprint = fingerprint,
    last_seen_at = now(),
    stale_since = null,
    requires_manual_verification = (status = 'unverified')
  where id = result_id;
  return jsonb_build_object('id', result_id, 'outcome', outcome);
end $$;

create or replace function public.mark_funding_source_snapshot_server(
  source uuid,
  seen_identifiers text[]
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception 'server_role_required' using errcode = '42501';
  end if;
  update public.funding_opportunities
  set stale_since = coalesce(stale_since, now()),
      requires_manual_verification = true
  where source_id = source and status <> 'archived'
    and not (unique_identifier = any(coalesce(seen_identifiers, '{}'::text[])));
end $$;

revoke all on function public.begin_funding_crawl_run_server(text,integer) from public,anon,authenticated;
revoke all on function public.finish_funding_crawl_run_server(uuid,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.ingest_funding_opportunity_server_v2(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.mark_funding_source_snapshot_server(uuid,text[]) from public,anon,authenticated;
grant execute on function public.begin_funding_crawl_run_server(text,integer) to service_role;
grant execute on function public.finish_funding_crawl_run_server(uuid,text,jsonb,text) to service_role;
grant execute on function public.ingest_funding_opportunity_server_v2(uuid,jsonb) to service_role;
grant execute on function public.mark_funding_source_snapshot_server(uuid,text[]) to service_role;

comment on table public.funding_crawl_runs is 'Persistent audit and lease ledger for manual and Vercel Cron Funding Radar executions.';
comment on column public.funding_opportunities.eligible_units is 'ISIMA units whose eligibility is confirmed by official source evidence.';
comment on column public.funding_opportunities.collaboration_units is 'Potential collaboration units; never treated as verified eligibility.';
