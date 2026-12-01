-- Step 09 prerequisite: close Step 08 version and category authorization gaps.

-- A stored object is immutable. Replacing a file must use a new object path and
-- a new document_versions row; no UPDATE policy is intentionally recreated.
drop policy if exists "authorized officers replace document objects" on storage.objects;

create or replace function private.enforce_document_version_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'pending' then
    raise exception 'Finalized document versions are immutable' using errcode = '42501';
  end if;

  if new.document_id <> old.document_id
    or new.version_number <> old.version_number
    or new.storage_path <> old.storage_path
    or new.original_filename <> old.original_filename
    or new.mime_type <> old.mime_type
    or new.size_bytes <> old.size_bytes
    or new.uploaded_by <> old.uploaded_by
    or new.created_at <> old.created_at then
    raise exception 'Document version metadata is immutable' using errcode = '42501';
  end if;

  if new.status not in ('ready', 'failed') then
    raise exception 'Pending versions may only be finalized as ready or failed' using errcode = '23514';
  end if;

  return new;
end
$$;

drop trigger if exists enforce_document_version_immutability on public.document_versions;
create trigger enforce_document_version_immutability
before update on public.document_versions
for each row execute function private.enforce_document_version_immutability();

create or replace function private.validate_document_current_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.current_version_id is not null and not exists (
    select 1
    from public.document_versions version
    where version.id = new.current_version_id
      and version.document_id = new.id
      and version.status = 'ready'
  ) then
    raise exception 'Current version must be a ready version of this document' using errcode = '23503';
  end if;
  return new;
end
$$;

drop trigger if exists validate_document_current_version on public.documents;
create constraint trigger validate_document_current_version
after insert or update of current_version_id on public.documents
deferrable initially immediate
for each row execute function private.validate_document_current_version();

-- Recreate category/document policies with explicit outer-row qualification.
drop policy if exists "authorized officers read categories" on public.document_categories;
drop policy if exists "authorized officers manage active categories" on public.document_categories;
drop policy if exists "authorized officers update active categories" on public.document_categories;
drop policy if exists "authorized officers create active documents" on public.documents;
drop policy if exists "authorized officers update active documents" on public.documents;

create policy "authorized officers read categories" on public.document_categories
for select to authenticated
using (exists (select 1 from public.workspaces w where w.id = document_categories.workspace_id));

create policy "authorized officers manage active categories" on public.document_categories
for insert to authenticated
with check (
  document_categories.created_by = (select auth.uid())
  and exists (select 1 from public.mandates m where m.id = document_categories.mandate_id and m.status = 'active')
  and exists (
    select 1 from public.workspaces w
    join public.officer_accounts o on o.id = (select auth.uid())
    where w.id = document_categories.workspace_id and o.is_active and (
      (o.role='HR' and w.unit_id=o.unit_id and w.type='HR') or
      (o.role='SECRETARY' and w.unit_id=o.unit_id and w.type in ('SECRETARY','FUNDING')) or
      (o.role='TREASURER' and w.unit_id=o.unit_id and w.type in ('TREASURER','FUNDING')) or
      (o.role='EXECUTIVE' and w.unit_id=o.unit_id and w.type='EXECUTIVE') or
      (o.role='ADMIN' and w.unit_id=o.unit_id and w.type='ADMIN')
    )
  )
);

create policy "authorized officers update active categories" on public.document_categories
for update to authenticated
using (
  exists (select 1 from public.mandates m where m.id = document_categories.mandate_id and m.status = 'active')
  and exists (
    select 1 from public.workspaces w join public.officer_accounts o on o.id=(select auth.uid())
    where w.id=document_categories.workspace_id and o.is_active and (
      (o.role='HR' and w.unit_id=o.unit_id and w.type='HR') or
      (o.role='SECRETARY' and w.unit_id=o.unit_id and w.type in ('SECRETARY','FUNDING')) or
      (o.role='TREASURER' and w.unit_id=o.unit_id and w.type in ('TREASURER','FUNDING')) or
      (o.role='EXECUTIVE' and w.unit_id=o.unit_id and w.type='EXECUTIVE') or
      (o.role='ADMIN' and w.unit_id=o.unit_id and w.type='ADMIN')
    )
  )
)
with check (
  exists (select 1 from public.mandates m where m.id = document_categories.mandate_id and m.status = 'active')
  and exists (
    select 1 from public.workspaces w join public.officer_accounts o on o.id=(select auth.uid())
    where w.id=document_categories.workspace_id and o.is_active and (
      (o.role='HR' and w.unit_id=o.unit_id and w.type='HR') or
      (o.role='SECRETARY' and w.unit_id=o.unit_id and w.type in ('SECRETARY','FUNDING')) or
      (o.role='TREASURER' and w.unit_id=o.unit_id and w.type in ('TREASURER','FUNDING')) or
      (o.role='EXECUTIVE' and w.unit_id=o.unit_id and w.type='EXECUTIVE') or
      (o.role='ADMIN' and w.unit_id=o.unit_id and w.type='ADMIN')
    )
  )
);

create policy "authorized officers create active documents" on public.documents
for insert to authenticated
with check (
  documents.created_by=(select auth.uid())
  and exists(select 1 from public.mandates m where m.id=documents.mandate_id and m.status='active')
  and exists(select 1 from public.document_categories c where c.id=documents.category_id and c.workspace_id=documents.workspace_id and c.mandate_id=documents.mandate_id)
  and exists (
    select 1 from public.workspaces w join public.officer_accounts o on o.id=(select auth.uid())
    where w.id=documents.workspace_id and o.is_active and (
      (o.role='HR' and w.unit_id=o.unit_id and w.type='HR') or
      (o.role='SECRETARY' and w.unit_id=o.unit_id and w.type in ('SECRETARY','FUNDING')) or
      (o.role='TREASURER' and w.unit_id=o.unit_id and w.type in ('TREASURER','FUNDING')) or
      (o.role='EXECUTIVE' and w.unit_id=o.unit_id and w.type='EXECUTIVE') or
      (o.role='ADMIN' and w.unit_id=o.unit_id and w.type='ADMIN')
    )
  )
);

create policy "authorized officers update active documents" on public.documents
for update to authenticated
using (
  exists(select 1 from public.mandates m where m.id=documents.mandate_id and m.status='active')
  and exists (
    select 1 from public.workspaces w join public.officer_accounts o on o.id=(select auth.uid())
    where w.id=documents.workspace_id and o.is_active and (
      (o.role='HR' and w.unit_id=o.unit_id and w.type='HR') or
      (o.role='SECRETARY' and w.unit_id=o.unit_id and w.type in ('SECRETARY','FUNDING')) or
      (o.role='TREASURER' and w.unit_id=o.unit_id and w.type in ('TREASURER','FUNDING')) or
      (o.role='EXECUTIVE' and w.unit_id=o.unit_id and w.type='EXECUTIVE') or
      (o.role='ADMIN' and w.unit_id=o.unit_id and w.type='ADMIN')
    )
  )
)
with check (
  exists(select 1 from public.mandates m where m.id=documents.mandate_id and m.status='active')
  and exists(select 1 from public.document_categories c where c.id=documents.category_id and c.workspace_id=documents.workspace_id and c.mandate_id=documents.mandate_id)
  and exists (
    select 1 from public.workspaces w join public.officer_accounts o on o.id=(select auth.uid())
    where w.id=documents.workspace_id and o.is_active and (
      (o.role='HR' and w.unit_id=o.unit_id and w.type='HR') or
      (o.role='SECRETARY' and w.unit_id=o.unit_id and w.type in ('SECRETARY','FUNDING')) or
      (o.role='TREASURER' and w.unit_id=o.unit_id and w.type in ('TREASURER','FUNDING')) or
      (o.role='EXECUTIVE' and w.unit_id=o.unit_id and w.type='EXECUTIVE') or
      (o.role='ADMIN' and w.unit_id=o.unit_id and w.type='ADMIN')
    )
  )
);
