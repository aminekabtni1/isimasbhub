drop policy funding_sources_admin_manage on public.funding_sources;
drop policy funding_sources_executive_read on public.funding_sources;

create policy funding_sources_admin_executive_read on public.funding_sources
for select to authenticated using (
  exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role in ('ADMIN','EXECUTIVE'))
);
create policy funding_sources_admin_insert on public.funding_sources
for insert to authenticated with check (
  exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='ADMIN')
);
create policy funding_sources_admin_update on public.funding_sources
for update to authenticated using (
  exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='ADMIN')
) with check (
  exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='ADMIN')
);
create policy funding_sources_admin_delete on public.funding_sources
for delete to authenticated using (
  exists(select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role='ADMIN')
);
