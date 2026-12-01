-- Step 14: public attendance submissions must cross the trusted application boundary.
-- The parameter names and signature remain unchanged for the Next.js endpoint.

revoke all on function public.submit_public_attendance(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_public_attendance(text, text, text, text)
  to service_role;

comment on function public.submit_public_attendance(text, text, text, text) is
  'Server-only attendance submission entry point. The application derives the request fingerprint; public clients cannot execute this RPC directly.';
