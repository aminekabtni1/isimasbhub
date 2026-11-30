create index if not exists scoring_rules_created_by_idx
  on public.scoring_rules (created_by)
  where created_by is not null;
