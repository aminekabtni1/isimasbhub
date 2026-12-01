create index if not exists document_categories_created_by_idx on public.document_categories(created_by) where created_by is not null;
create index if not exists documents_category_fk_idx on public.documents(category_id,mandate_id,workspace_id);
create index if not exists documents_mandate_id_idx on public.documents(mandate_id);
