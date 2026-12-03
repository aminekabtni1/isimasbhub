update public.funding_opportunities
set status = 'archived',
    raw_metadata = raw_metadata || jsonb_build_object(
      'archived_reason', 'superseded after correcting a year fragment parsed as a day',
      'canonical_cycle', '2027'
    )
where funding_organization = 'IEEE Computer Society'
  and title = 'Funding & Support'
  and application_opens_on = date '2026-01-20';
