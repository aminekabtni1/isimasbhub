update public.funding_opportunities
set status = 'archived',
    raw_metadata = raw_metadata || jsonb_build_object(
      'archived_reason', 'duplicate heading extracted before the canonical RAS Chapter Initiative Grants program',
      'canonical_unique_identifier', 'f5026330701c902e434c49da76709323caefcc789ee7d8bf8d279f1f8c3a601f'
    )
where funding_organization = 'IEEE Robotics and Automation Society'
  and title = 'Chapter Initiative Grant Available (2000$ maximum)';
