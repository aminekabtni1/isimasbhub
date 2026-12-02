create table public.attendance_form_fields (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  label text not null check (label = btrim(label) and label <> '' and char_length(label) <= 100),
  field_type text not null check (field_type in ('short_text','long_text','email','phone','number','dropdown','checkbox')),
  required boolean not null default false,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  position integer not null check (position >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.attendance_custom_responses (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  field_id uuid not null references public.attendance_form_fields(id),
  field_label text not null,
  field_type text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  unique (attendance_id, field_id)
);

create table public.attendance_custom_response_history (
  id uuid primary key default gen_random_uuid(), attendance_id uuid not null references public.attendance(id),
  field_id uuid not null references public.attendance_form_fields(id), old_response jsonb, new_response jsonb,
  reason text not null, corrected_by uuid not null references auth.users(id), corrected_at timestamptz not null default now()
);

create index attendance_form_fields_event_idx on public.attendance_form_fields(event_id, position) where deleted_at is null;
create unique index attendance_form_fields_active_position_idx on public.attendance_form_fields(event_id, position) where deleted_at is null;
create index attendance_custom_responses_attendance_idx on public.attendance_custom_responses(attendance_id);
alter table public.attendance_form_fields enable row level security;
alter table public.attendance_custom_responses enable row level security;
alter table public.attendance_custom_response_history enable row level security;
revoke all on public.attendance_form_fields, public.attendance_custom_responses, public.attendance_custom_response_history from public, anon, authenticated;
grant select on public.attendance_form_fields, public.attendance_custom_responses, public.attendance_custom_response_history to authenticated;

create policy attendance_form_fields_officer_read on public.attendance_form_fields for select to authenticated using (
  exists (select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role in ('HR','EXECUTIVE'))
);
create policy attendance_custom_responses_officer_read on public.attendance_custom_responses for select to authenticated using (
  exists (select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role in ('HR','EXECUTIVE'))
);
create policy attendance_custom_response_history_officer_read on public.attendance_custom_response_history for select to authenticated using (
  exists (select 1 from public.officer_accounts o where o.id=(select auth.uid()) and o.is_active and o.role in ('HR','EXECUTIVE'))
);

create function private.validate_attendance_custom_responses(target_event uuid, answers jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare field record; answer jsonb; value jsonb; result jsonb := '[]'::jsonb; text_value text;
begin
  if answers is null then answers := '[]'::jsonb; end if;
  if jsonb_typeof(answers) <> 'array' or jsonb_array_length(answers) > 40 then raise exception 'invalid_custom_responses'; end if;
  for field in select * from public.attendance_form_fields f where f.event_id=target_event and f.deleted_at is null order by f.position loop
    select item into answer from jsonb_array_elements(answers) item where item->>'fieldId'=field.id::text limit 1;
    value := answer->'value';
    text_value := nullif(btrim(coalesce(value #>> '{}','')), '');
    if field.required and (answer is null or value is null or value='null'::jsonb or (field.field_type <> 'checkbox' and text_value is null) or (field.field_type='checkbox' and value <> 'true'::jsonb)) then raise exception 'required_custom_field:%', field.label; end if;
    if answer is null or value is null or value='null'::jsonb or (field.field_type <> 'checkbox' and text_value is null) then continue; end if;
    if field.field_type in ('short_text','long_text','email','phone','number','dropdown') and jsonb_typeof(value) <> 'string' then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='checkbox' and jsonb_typeof(value) <> 'boolean' then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='short_text' and char_length(text_value)>250 then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='long_text' and char_length(text_value)>2000 then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='email' and (char_length(text_value)>254 or text_value !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='phone' and (char_length(text_value)>32 or text_value !~ '^[0-9+() .-]{3,32}$') then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='number' and text_value !~ '^-?[0-9]+([.][0-9]+)?$' then raise exception 'invalid_custom_field:%', field.label; end if;
    if field.field_type='dropdown' and not (field.options ? text_value) then raise exception 'invalid_custom_field:%', field.label; end if;
    result := result || jsonb_build_array(jsonb_build_object('fieldId',field.id,'label',field.label,'type',field.field_type,'value',case when field.field_type='checkbox' then value else to_jsonb(text_value) end));
  end loop;
  if exists (select 1 from jsonb_array_elements(answers) a where not exists (select 1 from public.attendance_form_fields f where f.id=(a->>'fieldId')::uuid and f.event_id=target_event and f.deleted_at is null)) then raise exception 'unknown_custom_field'; end if;
  return result;
end $$;
revoke all on function private.validate_attendance_custom_responses(uuid,jsonb) from public,anon,authenticated;

create function private.store_attendance_custom_responses(target_attendance uuid, validated jsonb, actor uuid default null)
returns void language sql security definer set search_path='' as $$
  insert into public.attendance_custom_responses(attendance_id,field_id,field_label,field_type,response,updated_by)
  select target_attendance,(item->>'fieldId')::uuid,item->>'label',item->>'type',item->'value',actor from jsonb_array_elements(validated) item
  on conflict(attendance_id,field_id) do update set response=excluded.response,updated_at=now(),updated_by=excluded.updated_by;
$$;
revoke all on function private.store_attendance_custom_responses(uuid,jsonb,uuid) from public,anon,authenticated;

create function public.configure_attendance_form(event_id uuid, full_name_required boolean, ieee_id_required boolean, fields jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); mandate_status text; item jsonb; field_id uuid; ids uuid[]:='{}'; pos int:=0; opts jsonb;
begin
  if not full_name_required and not ieee_id_required then raise exception 'identity_field_required'; end if;
  if not exists(select 1 from public.officer_accounts o where o.id=actor and o.is_active and o.role='HR') then raise exception 'HR authorization required' using errcode='42501'; end if;
  select m.status into mandate_status from public.events e join public.mandates m on m.id=e.mandate_id where e.id=configure_attendance_form.event_id and e.deleted_at is null for update of e;
  if mandate_status is distinct from 'active' then raise exception 'active_event_required' using errcode='42501'; end if;
  if jsonb_typeof(fields)<>'array' or jsonb_array_length(fields)>20 then raise exception 'invalid_fields'; end if;
  update public.attendance_form_fields set position=position+1000 where attendance_form_fields.event_id=configure_attendance_form.event_id and deleted_at is null;
  for item in select value from jsonb_array_elements(fields) loop
    field_id:=coalesce(nullif(item->>'id','')::uuid,gen_random_uuid()); opts:=coalesce(item->'options','[]'::jsonb);
    if coalesce(btrim(item->>'label'),'')='' or char_length(btrim(item->>'label'))>100 or item->>'type' not in ('short_text','long_text','email','phone','number','dropdown','checkbox') then raise exception 'invalid_field'; end if;
    if jsonb_typeof(opts)<>'array' or (item->>'type'='dropdown' and jsonb_array_length(opts)<1) or jsonb_array_length(opts)>50 then raise exception 'invalid_options'; end if;
    if exists(select 1 from jsonb_array_elements_text(opts) x where btrim(x)='' or char_length(x)>100) then raise exception 'invalid_options'; end if;
    insert into public.attendance_form_fields(id,event_id,label,field_type,required,options,position,created_by)
    values(field_id,configure_attendance_form.event_id,btrim(item->>'label'),item->>'type',coalesce((item->>'required')::boolean,false),opts,pos,actor)
    on conflict(id) do update set label=excluded.label,field_type=excluded.field_type,required=excluded.required,options=excluded.options,position=excluded.position,updated_at=now(),deleted_at=null
    where attendance_form_fields.event_id=configure_attendance_form.event_id;
    ids:=array_append(ids,field_id); pos:=pos+1;
  end loop;
  update public.attendance_form_fields set deleted_at=now(),updated_at=now() where attendance_form_fields.event_id=configure_attendance_form.event_id and not(id=any(ids)) and deleted_at is null;
  update public.events set full_name_required=configure_attendance_form.full_name_required,ieee_id_required=configure_attendance_form.ieee_id_required where id=configure_attendance_form.event_id;
end $$;
revoke all on function public.configure_attendance_form(uuid,boolean,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.configure_attendance_form(uuid,boolean,boolean,jsonb) to authenticated;

create function public.get_public_attendance_fields(event_token text)
returns table(id uuid,label text,field_type text,required boolean,options jsonb,"position" integer)
language sql security definer set search_path='' stable as $$
 select f.id,f.label,f.field_type,f.required,f.options,f.position from public.events e join public.attendance_form_fields f on f.event_id=e.id where e.public_token=event_token and e.deleted_at is null and f.deleted_at is null order by f.position;
$$;
revoke all on function public.get_public_attendance_fields(text) from public,authenticated;
grant execute on function public.get_public_attendance_fields(text) to anon,service_role;

alter function public.submit_public_attendance(text,text,text,text) rename to submit_public_attendance_identity_only;
revoke all on function public.submit_public_attendance_identity_only(text,text,text,text) from public,anon,authenticated;
create function public.submit_public_attendance(event_token text,full_name text,ieee_id text,request_fingerprint text)
returns table(submission_id uuid,match_status text,attendance_created boolean) language sql security definer set search_path='' as $$
  select * from public.submit_public_attendance_identity_only(event_token,full_name,ieee_id,request_fingerprint);
$$;
revoke all on function public.submit_public_attendance(text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_public_attendance(text,text,text,text) to service_role;
create function public.submit_public_attendance(event_token text,full_name text,ieee_id text,request_fingerprint text,custom_responses jsonb)
returns table(submission_id uuid,match_status text,attendance_created boolean) language plpgsql security definer set search_path='' as $$
declare result record; event_id uuid; attendance_id uuid; validated jsonb;
begin
  select e.id into event_id from public.events e where e.public_token=submit_public_attendance.event_token and e.deleted_at is null;
  validated:=private.validate_attendance_custom_responses(event_id,custom_responses);
  select * into result from private.submit_public_attendance_internal(event_token,full_name,ieee_id,request_fingerprint);
  select a.id into attendance_id from public.attendance a where a.submission_id=result.submission_id;
  perform private.store_attendance_custom_responses(attendance_id,validated,null);
  return query select result.submission_id,result.match_status,result.attendance_created;
end $$;
revoke all on function public.submit_public_attendance(text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_public_attendance(text,text,text,text,jsonb) to service_role;

create function public.update_attendance_custom_responses(attendance_id uuid,event_id uuid,responses jsonb,reason text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); validated jsonb;
begin
  if coalesce(btrim(reason),'')='' then raise exception 'correction_reason_required'; end if;
  if not exists(select 1 from public.officer_accounts o where o.id=actor and o.is_active and o.role='HR') then raise exception 'HR authorization required' using errcode='42501'; end if;
  if not exists(select 1 from public.attendance a join public.events e on e.id=a.event_id join public.mandates m on m.id=e.mandate_id where a.id=update_attendance_custom_responses.attendance_id and e.id=update_attendance_custom_responses.event_id and m.status='active' and e.deleted_at is null) then raise exception 'active_attendance_required' using errcode='42501'; end if;
  validated:=private.validate_attendance_custom_responses(update_attendance_custom_responses.event_id,responses);
  insert into public.attendance_custom_response_history(attendance_id,field_id,old_response,new_response,reason,corrected_by)
  select update_attendance_custom_responses.attendance_id,f.id,r.response,x->'value',btrim(reason),actor
  from public.attendance_form_fields f left join public.attendance_custom_responses r on r.attendance_id=update_attendance_custom_responses.attendance_id and r.field_id=f.id
  left join jsonb_array_elements(validated) x on (x->>'fieldId')::uuid=f.id
  where f.event_id=update_attendance_custom_responses.event_id and f.deleted_at is null and r.response is distinct from x->'value';
  perform private.store_attendance_custom_responses(update_attendance_custom_responses.attendance_id,validated,actor);
  delete from public.attendance_custom_responses r using public.attendance_form_fields f
  where r.attendance_id=update_attendance_custom_responses.attendance_id and f.id=r.field_id and f.deleted_at is null
    and not exists(select 1 from jsonb_array_elements(validated) x where (x->>'fieldId')::uuid=r.field_id);
end $$;
revoke all on function public.update_attendance_custom_responses(uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.update_attendance_custom_responses(uuid,uuid,jsonb,text) to authenticated;
