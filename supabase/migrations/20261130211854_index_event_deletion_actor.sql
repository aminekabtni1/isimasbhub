create index if not exists events_deleted_by_idx
  on public.events (deleted_by)
  where deleted_by is not null;
