-- Step 12: Executive archive categories.
-- Existing workspace, document, Storage, HR, Secretary and Treasurer RLS already
-- grants Executive read access across non-admin workspaces and write access only
-- to the SB Executive workspace.

insert into public.document_categories (mandate_id, workspace_id, name, is_handover)
select mandate.id, workspace.id, category.name, category.name = 'Handover'
from public.mandates mandate
cross join public.workspaces workspace
cross join (values
  ('Executive documents'),
  ('Official correspondence'),
  ('Handover'),
  ('Other documents')
) as category(name)
where workspace.type = 'EXECUTIVE'
on conflict do nothing;
