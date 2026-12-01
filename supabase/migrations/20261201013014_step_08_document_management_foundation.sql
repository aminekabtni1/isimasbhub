-- Step 08: reusable private document archive and Storage authorization.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 26214400, array[
  'application/pdf','image/png','image/jpeg','image/webp','text/plain','text/csv',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'
]) on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

create function private.can_access_document_workspace(user_id uuid, target_workspace uuid, write_access boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.officer_accounts officer join public.workspaces workspace on workspace.id=target_workspace
    where officer.id=user_id and officer.is_active and (
      (officer.role='HR' and workspace.unit_id=officer.unit_id and workspace.type='HR') or
      (officer.role='SECRETARY' and workspace.unit_id=officer.unit_id and workspace.type in ('SECRETARY','FUNDING')) or
      (officer.role='TREASURER' and workspace.unit_id=officer.unit_id and workspace.type in ('TREASURER','FUNDING')) or
      (officer.role='EXECUTIVE' and ((not write_access and workspace.type<>'ADMIN') or (write_access and workspace.unit_id=officer.unit_id and workspace.type='EXECUTIVE'))) or
      (officer.role='ADMIN' and workspace.unit_id=officer.unit_id and workspace.type='ADMIN')
    )
  )
$$;
revoke all on function private.can_access_document_workspace(uuid,uuid,boolean) from public,anon,authenticated;

create table public.document_categories (
 id uuid primary key default gen_random_uuid(), mandate_id uuid not null references public.mandates(id) on delete restrict,
 workspace_id uuid not null references public.workspaces(id) on delete restrict, name text not null, is_handover boolean not null default false,
 created_by uuid references auth.users(id) on delete restrict, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint document_categories_name check(name=btrim(name) and name<>''), unique(id,mandate_id,workspace_id)
);
create unique index document_categories_name_key on public.document_categories(mandate_id,workspace_id,lower(name));
create unique index document_categories_handover_key on public.document_categories(mandate_id,workspace_id) where is_handover;
create index document_categories_workspace_idx on public.document_categories(workspace_id,mandate_id);

create table public.documents (
 id uuid primary key default gen_random_uuid(), mandate_id uuid not null references public.mandates(id) on delete restrict,
 workspace_id uuid not null references public.workspaces(id) on delete restrict, category_id uuid not null,
 name text not null, created_by uuid not null references auth.users(id) on delete restrict, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 deleted_at timestamptz, deleted_by uuid references auth.users(id) on delete restrict,
 constraint documents_name check(name=btrim(name) and name<>''), constraint documents_category_fk foreign key(category_id,mandate_id,workspace_id) references public.document_categories(id,mandate_id,workspace_id),
 constraint documents_delete_consistency check((deleted_at is null and deleted_by is null) or (deleted_at is not null and deleted_by is not null))
);
create index documents_directory_idx on public.documents(workspace_id,mandate_id,category_id,deleted_at);
create index documents_search_idx on public.documents(workspace_id,mandate_id,lower(name));
create index documents_created_by_idx on public.documents(created_by); create index documents_deleted_by_idx on public.documents(deleted_by) where deleted_by is not null;

create table public.document_versions (
 id uuid primary key default gen_random_uuid(), document_id uuid not null references public.documents(id) on delete restrict,
 version_number integer not null check(version_number>0), storage_path text not null unique, original_filename text not null,
 mime_type text not null, size_bytes bigint not null check(size_bytes>0 and size_bytes<=26214400), checksum_sha256 text,
 status text not null default 'pending' check(status in ('pending','ready','failed')), uploaded_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(), unique(document_id,version_number),
 constraint document_versions_mime check(mime_type in ('application/pdf','image/png','image/jpeg','image/webp','text/plain','text/csv','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'))
);
create index document_versions_document_idx on public.document_versions(document_id,version_number desc); create index document_versions_uploaded_by_idx on public.document_versions(uploaded_by);
alter table public.documents add column current_version_id uuid references public.document_versions(id) on delete restrict;
create index documents_current_version_idx on public.documents(current_version_id);

alter table public.document_categories enable row level security; alter table public.documents enable row level security; alter table public.document_versions enable row level security;
revoke all on public.document_categories,public.documents,public.document_versions from anon,authenticated;
grant select,insert,update on public.document_categories,public.documents,public.document_versions to authenticated;

create policy "authorized officers read categories" on public.document_categories for select to authenticated using(private.can_access_document_workspace((select auth.uid()),workspace_id,false));
create policy "authorized officers manage active categories" on public.document_categories for insert to authenticated with check(private.can_access_document_workspace((select auth.uid()),workspace_id,true) and created_by=(select auth.uid()) and exists(select 1 from public.mandates m where m.id=mandate_id and m.status='active'));
create policy "authorized officers update active categories" on public.document_categories for update to authenticated using(private.can_access_document_workspace((select auth.uid()),workspace_id,true) and exists(select 1 from public.mandates m where m.id=mandate_id and m.status='active')) with check(private.can_access_document_workspace((select auth.uid()),workspace_id,true) and exists(select 1 from public.mandates m where m.id=mandate_id and m.status='active'));
create policy "authorized officers read documents" on public.documents for select to authenticated using(private.can_access_document_workspace((select auth.uid()),workspace_id,false));
create policy "authorized officers create active documents" on public.documents for insert to authenticated with check(private.can_access_document_workspace((select auth.uid()),workspace_id,true) and created_by=(select auth.uid()) and exists(select 1 from public.mandates m where m.id=mandate_id and m.status='active'));
create policy "authorized officers update active documents" on public.documents for update to authenticated using(private.can_access_document_workspace((select auth.uid()),workspace_id,true) and exists(select 1 from public.mandates m where m.id=mandate_id and m.status='active')) with check(private.can_access_document_workspace((select auth.uid()),workspace_id,true) and exists(select 1 from public.mandates m where m.id=mandate_id and m.status='active'));
create policy "authorized officers read versions" on public.document_versions for select to authenticated using(exists(select 1 from public.documents d where d.id=document_id and private.can_access_document_workspace((select auth.uid()),d.workspace_id,false)));
create policy "authorized officers create active versions" on public.document_versions for insert to authenticated with check(uploaded_by=(select auth.uid()) and exists(select 1 from public.documents d join public.mandates m on m.id=d.mandate_id where d.id=document_id and m.status='active' and d.deleted_at is null and private.can_access_document_workspace((select auth.uid()),d.workspace_id,true)));
create policy "authorized officers finalize active versions" on public.document_versions for update to authenticated using(exists(select 1 from public.documents d join public.mandates m on m.id=d.mandate_id where d.id=document_id and m.status='active' and private.can_access_document_workspace((select auth.uid()),d.workspace_id,true))) with check(exists(select 1 from public.documents d join public.mandates m on m.id=d.mandate_id where d.id=document_id and m.status='active' and private.can_access_document_workspace((select auth.uid()),d.workspace_id,true)));

create trigger set_document_categories_updated_at before update on public.document_categories for each row execute function private.set_updated_at();
create trigger set_documents_updated_at before update on public.documents for each row execute function private.set_updated_at();

insert into public.document_categories(mandate_id,workspace_id,name,is_handover)
select mandate.id,workspace.id,'Handover',true from public.mandates mandate cross join public.workspaces workspace where workspace.type<>'FUNDING' on conflict do nothing;

create policy "authorized officers read document objects" on storage.objects for select to authenticated using(bucket_id='documents' and exists(select 1 from public.document_versions v join public.documents d on d.id=v.document_id where v.storage_path=storage.objects.name and v.status='ready' and private.can_access_document_workspace((select auth.uid()),d.workspace_id,false)));
create policy "authorized officers upload document objects" on storage.objects for insert to authenticated with check(bucket_id='documents' and exists(select 1 from public.document_versions v join public.documents d on d.id=v.document_id join public.mandates m on m.id=d.mandate_id where v.storage_path=storage.objects.name and v.status='pending' and m.status='active' and d.deleted_at is null and private.can_access_document_workspace((select auth.uid()),d.workspace_id,true)));
create policy "authorized officers replace document objects" on storage.objects for update to authenticated using(bucket_id='documents' and exists(select 1 from public.document_versions v join public.documents d on d.id=v.document_id join public.mandates m on m.id=d.mandate_id where v.storage_path=storage.objects.name and m.status='active' and private.can_access_document_workspace((select auth.uid()),d.workspace_id,true))) with check(bucket_id='documents');

