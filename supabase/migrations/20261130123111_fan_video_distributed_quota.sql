begin;
create table if not exists bigonze_private.fan_video_rate_config(id boolean primary key default true check(id), secret_hash text not null check(secret_hash ~ '^[0-9a-f]{64}$'));
create table if not exists bigonze_private.fan_video_rate_events(client_key text not null check(client_key ~ '^[0-9a-f]{64}$'), requested_at timestamptz not null default clock_timestamp());
create index if not exists fan_video_rate_client_time on bigonze_private.fan_video_rate_events(client_key,requested_at);
create index if not exists fan_video_rate_time on bigonze_private.fan_video_rate_events(requested_at);
alter table bigonze_private.fan_video_rate_config enable row level security;
alter table bigonze_private.fan_video_rate_events enable row level security;
revoke all on bigonze_private.fan_video_rate_config,bigonze_private.fan_video_rate_events from public,anon,authenticated;
create or replace function public.consume_fan_video_quota(p_secret text,p_client_key text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_cutoff timestamptz;
begin
  if p_secret is null or length(p_secret)<>64 or p_client_key is null or p_client_key !~ '^[0-9a-f]{64}$' or not exists(select 1 from bigonze_private.fan_video_rate_config where id and secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then
    raise exception using errcode='42501',message='QUOTA_ACCESS_DENIED';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fan-video:'||p_client_key,0));
  v_cutoff:=clock_timestamp()-interval '10 minutes';
  delete from bigonze_private.fan_video_rate_events where client_key=p_client_key and requested_at<=v_cutoff;
  if (select count(*) from bigonze_private.fan_video_rate_events where client_key=p_client_key and requested_at>v_cutoff)>=8 then return false; end if;
  insert into bigonze_private.fan_video_rate_events(client_key) values(p_client_key);
  -- Bound retention without collecting IP addresses or storing raw credentials.
  if random()<0.05 then delete from bigonze_private.fan_video_rate_events where requested_at<=v_cutoff; end if;
  return true;
end $$;
revoke all on function public.consume_fan_video_quota(text,text) from public;
grant execute on function public.consume_fan_video_quota(text,text) to anon,authenticated;
commit;