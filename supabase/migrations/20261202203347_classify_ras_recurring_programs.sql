update public.funding_opportunities
set is_recurring_program = true,
    program_identifier = case title
      when 'Chapter Start-Up Grants (up to $500)' then '20a2a97e98bfa2d2b8ce79858ab0d788'
      when 'Chapter Initiative Grants (up to $2,000)' then '765288967431fc8d14299531d957d146'
    end,
    cycle_identifier = 'recurring'
where funding_organization = 'IEEE Robotics and Automation Society'
  and title in ('Chapter Start-Up Grants (up to $500)', 'Chapter Initiative Grants (up to $2,000)');
