-- Step 03: restrict Auth users to server-provisioned officer identities.
-- Remote migration version: 20261130133003.

alter table public.officer_accounts
  add constraint officer_accounts_username_check
  check (
    username in (
      'admin',
      'sb_executive',
      'sb_hr',
      'sb_secretary',
      'cs_secretary',
      'cis_secretary',
      'ras_secretary',
      'wie_secretary',
      'sb_treasurer',
      'cs_treasurer',
      'cis_treasurer',
      'ras_treasurer',
      'wie_treasurer'
    )
  );

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.enforce_officer_auth_identity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  expected_email text;
  expected_role text;
  expected_unit text;
  position_username text := new.raw_app_meta_data ->> 'position_username';
begin
  if new.raw_app_meta_data ->> 'account_type' is distinct from 'officer' then
    raise exception using
      errcode = 'insufficient_privilege',
      message = 'Public registration is disabled.';
  end if;

  case position_username
    when 'admin' then
      expected_email := 'admin@officers.isima-sbhub.internal';
      expected_role := 'ADMIN';
      expected_unit := 'SB';
    when 'sb_executive' then
      expected_email := 'sb_executive@officers.isima-sbhub.internal';
      expected_role := 'EXECUTIVE';
      expected_unit := 'SB';
    when 'sb_hr' then
      expected_email := 'sb_hr@officers.isima-sbhub.internal';
      expected_role := 'HR';
      expected_unit := 'SB';
    when 'sb_secretary' then
      expected_email := 'sb_secretary@officers.isima-sbhub.internal';
      expected_role := 'SECRETARY';
      expected_unit := 'SB';
    when 'cs_secretary' then
      expected_email := 'cs_secretary@officers.isima-sbhub.internal';
      expected_role := 'SECRETARY';
      expected_unit := 'CS';
    when 'cis_secretary' then
      expected_email := 'cis_secretary@officers.isima-sbhub.internal';
      expected_role := 'SECRETARY';
      expected_unit := 'CIS';
    when 'ras_secretary' then
      expected_email := 'ras_secretary@officers.isima-sbhub.internal';
      expected_role := 'SECRETARY';
      expected_unit := 'RAS';
    when 'wie_secretary' then
      expected_email := 'wie_secretary@officers.isima-sbhub.internal';
      expected_role := 'SECRETARY';
      expected_unit := 'WIE';
    when 'sb_treasurer' then
      expected_email := 'sb_treasurer@officers.isima-sbhub.internal';
      expected_role := 'TREASURER';
      expected_unit := 'SB';
    when 'cs_treasurer' then
      expected_email := 'cs_treasurer@officers.isima-sbhub.internal';
      expected_role := 'TREASURER';
      expected_unit := 'CS';
    when 'cis_treasurer' then
      expected_email := 'cis_treasurer@officers.isima-sbhub.internal';
      expected_role := 'TREASURER';
      expected_unit := 'CIS';
    when 'ras_treasurer' then
      expected_email := 'ras_treasurer@officers.isima-sbhub.internal';
      expected_role := 'TREASURER';
      expected_unit := 'RAS';
    when 'wie_treasurer' then
      expected_email := 'wie_treasurer@officers.isima-sbhub.internal';
      expected_role := 'TREASURER';
      expected_unit := 'WIE';
    else
      raise exception using
        errcode = 'insufficient_privilege',
        message = 'This officer identity is not authorized.';
  end case;

  if lower(new.email) is distinct from expected_email
    or new.raw_app_meta_data ->> 'role' is distinct from expected_role
    or new.raw_app_meta_data ->> 'unit_code' is distinct from expected_unit then
    raise exception using
      errcode = 'insufficient_privilege',
      message = 'The officer identity mapping is invalid.';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_officer_auth_identity()
  from public, anon, authenticated, service_role;

create trigger enforce_officer_auth_identity_before_insert
before insert on auth.users
for each row
execute function private.enforce_officer_auth_identity();
