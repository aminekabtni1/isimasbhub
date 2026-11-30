-- Step 03 correction: rely on the hosted Supabase Auth configuration to reject
-- public and anonymous sign-ups. The previous BEFORE INSERT trigger ran before
-- GoTrue had written admin-supplied app_metadata, so it also rejected valid
-- auth.admin.createUser() calls.
-- Remote migration version: 20261130135133.

drop trigger if exists enforce_officer_auth_identity_before_insert on auth.users;

drop function if exists private.enforce_officer_auth_identity();
