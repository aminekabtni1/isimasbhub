-- Step 10: Treasurer document drafts and generated financial documents.

insert into public.document_categories (mandate_id, workspace_id, name, is_handover)
select mandate.id, workspace.id, category.name, category.name = 'Handover'
from public.mandates mandate
cross join public.workspaces workspace
cross join (values
  ('Invoices'),
  ('Receipts'),
  ('Sponsorships'),
  ('Financial reports'),
  ('Handover'),
  ('Other documents')
) as category(name)
where workspace.type = 'TREASURER'
on conflict do nothing;

create table public.financial_documents (
  id uuid primary key default gen_random_uuid(),
  mandate_id uuid not null references public.mandates(id) on delete restrict,
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  event_id uuid references public.events(id) on delete restrict,
  document_id uuid unique references public.documents(id) on delete restrict,
  document_type text not null check (document_type in ('invoice','receipt','sponsorship','financial_report')),
  title text not null default '',
  document_date date,
  counterparty text not null default '',
  reference_number text not null default '',
  currency text not null default 'TND',
  amount numeric(14,3),
  details text not null default '',
  status text not null default 'draft' check (status in ('draft','finalized')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finalized_at timestamptz,
  constraint financial_documents_title_length check (char_length(title) <= 200),
  constraint financial_documents_counterparty_length check (char_length(counterparty) <= 300),
  constraint financial_documents_reference_length check (char_length(reference_number) <= 100),
  constraint financial_documents_currency check (currency ~ '^[A-Z]{3}$'),
  constraint financial_documents_amount check (amount is null or amount >= 0),
  constraint financial_documents_status_consistency check (
    (status='draft' and document_id is null and finalized_at is null)
    or (status='finalized' and document_id is not null and finalized_at is not null)
  )
);

create index financial_documents_workspace_mandate_idx on public.financial_documents(workspace_id, mandate_id, status, document_date desc);
create index financial_documents_mandate_id_idx on public.financial_documents(mandate_id);
create index financial_documents_event_id_idx on public.financial_documents(event_id) where event_id is not null;
create index financial_documents_created_by_idx on public.financial_documents(created_by);
create index financial_documents_updated_by_idx on public.financial_documents(updated_by);

create function private.enforce_financial_document_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  expected_category text;
begin
  if tg_op = 'UPDATE' and old.status = 'finalized' and new is distinct from old then
    raise exception 'Finalized financial documents are immutable' using errcode = '42501';
  end if;

  if new.event_id is not null and not exists (
    select 1 from public.events event
    where event.id = new.event_id and event.mandate_id = new.mandate_id
  ) then
    raise exception 'Referenced event must belong to the same mandate' using errcode = '23503';
  end if;

  if new.status = 'finalized' then
    if btrim(new.title) = '' or new.document_date is null then
      raise exception 'Title and document date are required before finalization' using errcode = '23514';
    end if;
    expected_category := case new.document_type
      when 'invoice' then 'Invoices'
      when 'receipt' then 'Receipts'
      when 'sponsorship' then 'Sponsorships'
      when 'financial_report' then 'Financial reports'
    end;
    if not exists (
      select 1
      from public.documents document
      join public.document_categories category on category.id = document.category_id
      where document.id = new.document_id
        and document.workspace_id = new.workspace_id
        and document.mandate_id = new.mandate_id
        and category.workspace_id = new.workspace_id
        and category.mandate_id = new.mandate_id
        and category.name = expected_category
        and document.current_version_id is not null
        and document.deleted_at is null
    ) then
      raise exception 'Finalized document must belong to its matching Treasurer archive category' using errcode = '23503';
    end if;
  end if;
  return new;
end
$$;

create trigger set_financial_documents_updated_at
before update on public.financial_documents
for each row execute function private.set_updated_at();

create trigger enforce_financial_document_integrity
before insert or update on public.financial_documents
for each row execute function private.enforce_financial_document_integrity();

alter table public.financial_documents enable row level security;
revoke all on public.financial_documents from anon, authenticated;
grant select, insert, update on public.financial_documents to authenticated;

create policy "authorized officers read financial documents" on public.financial_documents
for select to authenticated
using (exists (select 1 from public.workspaces workspace where workspace.id = financial_documents.workspace_id));

create policy "treasurers create active financial documents" on public.financial_documents
for insert to authenticated
with check (
  financial_documents.created_by = (select auth.uid())
  and financial_documents.updated_by = (select auth.uid())
  and financial_documents.status = 'draft'
  and exists (select 1 from public.mandates mandate where mandate.id = financial_documents.mandate_id and mandate.status = 'active')
  and exists (
    select 1 from public.workspaces workspace
    join public.officer_accounts officer on officer.id = (select auth.uid())
    where workspace.id = financial_documents.workspace_id
      and workspace.type = 'TREASURER'
      and workspace.unit_id = officer.unit_id
      and officer.role = 'TREASURER'
      and officer.is_active
  )
);

create policy "treasurers update active financial documents" on public.financial_documents
for update to authenticated
using (
  financial_documents.status = 'draft'
  and exists (select 1 from public.mandates mandate where mandate.id = financial_documents.mandate_id and mandate.status = 'active')
  and exists (
    select 1 from public.workspaces workspace
    join public.officer_accounts officer on officer.id = (select auth.uid())
    where workspace.id = financial_documents.workspace_id
      and workspace.type = 'TREASURER'
      and workspace.unit_id = officer.unit_id
      and officer.role = 'TREASURER'
      and officer.is_active
  )
)
with check (
  financial_documents.updated_by = (select auth.uid())
  and exists (select 1 from public.mandates mandate where mandate.id = financial_documents.mandate_id and mandate.status = 'active')
  and exists (
    select 1 from public.workspaces workspace
    join public.officer_accounts officer on officer.id = (select auth.uid())
    where workspace.id = financial_documents.workspace_id
      and workspace.type = 'TREASURER'
      and workspace.unit_id = officer.unit_id
      and officer.role = 'TREASURER'
      and officer.is_active
  )
);
