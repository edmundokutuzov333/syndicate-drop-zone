begin;
create schema if not exists tupratu_private;
revoke all on schema tupratu_private from public,anon,authenticated;
create table tupratu_private.fan_codes (
 device_hash text primary key check(device_hash ~ '^[0-9a-f]{64}$'),
 fan_code integer generated always as identity (start with 1000000 minvalue 1000000 maxvalue 9999999 no cycle) unique not null,
 created_at timestamptz not null default now()
);
alter table tupratu_private.fan_codes enable row level security;
revoke all on tupratu_private.fan_codes from public,anon,authenticated;
create function public.allocate_tupratu_fan_code(p_secret text,p_device_hash text)
returns integer language plpgsql security definer set search_path='' as $$
declare v_code integer;
begin
 if p_secret is null or length(p_secret)<>64 or p_device_hash is null or p_device_hash !~ '^[0-9a-f]{64}$' or not exists(select 1 from bigonze_private.fan_video_rate_config where id and secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then
  raise exception using errcode='42501',message='ACCESS_DENIED';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('tupratu-fan:'||p_device_hash,0));
 select fan_code into v_code from tupratu_private.fan_codes where device_hash=p_device_hash;
 if found then return v_code; end if;
 insert into tupratu_private.fan_codes(device_hash) values(p_device_hash) returning fan_code into v_code;
 return v_code;
end $$;
revoke all on function public.allocate_tupratu_fan_code(text,text) from public;
grant execute on function public.allocate_tupratu_fan_code(text,text) to anon,authenticated;
commit;