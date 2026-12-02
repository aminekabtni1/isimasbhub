-- Permit HR's existing RLS-protected insert path to store guest identity fields.
grant insert (attendee_full_name, attendee_ieee_id) on table public.attendance to authenticated;
