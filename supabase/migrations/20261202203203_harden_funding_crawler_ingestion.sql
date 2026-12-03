update public.funding_sources
set monitoring_mode = 'manual',
    last_check_status = 'manual_only',
    crawler_config = '{}'::jsonb,
    accessibility_notes = accessibility_notes || ' Live verification found the endpoint unsuitable for reliable bounded automation; retained for manual monitoring.'
where name in ('IEEE PES Member-Driven Initiatives', 'IEEE SPAx Funding', 'IEEE Student Branch Resources');

create or replace function public.ingest_funding_opportunity_server(source uuid, payload jsonb)
returns uuid language sql security definer set search_path = '' as $$
  select private.ingest_funding_opportunity(source, payload)
$$;
revoke all on function public.ingest_funding_opportunity_server(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_funding_opportunity_server(uuid, jsonb) to service_role;

create or replace function public.record_funding_source_check_server(source uuid, check_status text, check_error text default null)
returns void language sql security definer set search_path = '' as $$
  select private.record_funding_source_check(source, check_status, check_error)
$$;
revoke all on function public.record_funding_source_check_server(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_funding_source_check_server(uuid, text, text) to service_role;

comment on function public.ingest_funding_opportunity_server(uuid, jsonb) is 'Service-role-only PostgREST entry point for Funding Radar ingestion.';
comment on function public.record_funding_source_check_server(uuid, text, text) is 'Service-role-only PostgREST entry point for crawler source health updates.';
