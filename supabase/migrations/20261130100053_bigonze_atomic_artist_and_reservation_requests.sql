begin;
alter table public.bigonze_artists add constraint bigonze_spotify_id_check check (spotify_artist_id is null or spotify_artist_id='' or spotify_artist_id ~ '^[A-Za-z0-9]{22}$');
alter table public.bigonze_artist_releases add constraint bigonze_youtube_id_check check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');
create or replace function public.save_bigonze_artist(p_artist_id uuid,p_profile jsonb,p_releases jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare r jsonb; v_count integer;
begin
 if (select public.current_admin_role()) not in ('OWNER','ADMIN','EDITOR') or (select public.current_admin_role()) is null then raise exception 'ACESSO_NEGADO' using errcode='42501'; end if;
 if jsonb_typeof(p_profile) is distinct from 'object' or jsonb_typeof(p_releases) is distinct from 'array' or jsonb_array_length(p_releases)>100 then raise exception 'DADOS_INVALIDOS'; end if;
 if nullif(btrim(p_profile->>'name'),'') is null or nullif(btrim(p_profile->>'slug'),'') is null or (p_profile->>'slug') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'PERFIL_INVALIDO'; end if;
 perform 1 from public.bigonze_artists where id=p_artist_id for update;
 if not found then raise exception 'ARTISTA_INDISPONIVEL'; end if;
 select count(distinct (v->>'position')::int) into v_count from jsonb_array_elements(p_releases) v;
 if v_count<>jsonb_array_length(p_releases) then raise exception 'POSICAO_DUPLICADA'; end if;
 update public.bigonze_artists set name=btrim(p_profile->>'name'),slug=btrim(p_profile->>'slug'),code=btrim(p_profile->>'code'),bio=coalesce(p_profile->>'bio',''),frase=coalesce(p_profile->>'frase',''),role=coalesce(p_profile->>'role',''),studio=coalesce(p_profile->>'studio',''),edition=coalesce(p_profile->>'edition','01'),presence=coalesce(p_profile->>'presence',''),spotify_artist_id=nullif(btrim(p_profile->>'spotify_artist_id'),''),photo_url=nullif(p_profile->>'photo_url',''),status=coalesce(p_profile->>'status','draft'),updated_at=now() where id=p_artist_id;
 delete from public.bigonze_artist_releases where artist_id=p_artist_id and position not in (select (v->>'position')::int from jsonb_array_elements(p_releases) v);
 for r in select value from jsonb_array_elements(p_releases) loop
 if nullif(btrim(r->>'title'),'') is null or coalesce((r->>'position')::int,0)<1 then raise exception 'LANCAMENTO_INVALIDO'; end if;
 insert into public.bigonze_artist_releases(artist_id,position,title,youtube_id,status) values(p_artist_id,(r->>'position')::int,btrim(r->>'title'),nullif(btrim(r->>'youtube_id'),''),coalesce(r->>'status','draft'))
 on conflict(artist_id,position) do update set title=excluded.title,youtube_id=excluded.youtube_id,status=excluded.status,updated_at=now();
 end loop;
end $$;
revoke all on function public.save_bigonze_artist(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.save_bigonze_artist(uuid,jsonb,jsonb) to authenticated;
create schema if not exists bigonze_private;
revoke all on schema bigonze_private from public,anon,authenticated;
create table bigonze_private.reservation_requests(request_id uuid primary key,payload jsonb not null,result jsonb not null,created_at timestamptz not null default now());
alter table bigonze_private.reservation_requests enable row level security;
create or replace function public.reserve_bigonze_unit(p_request_id uuid,p_product_id text,p_product_name text,p_variant_id text,p_size text,p_alias text,p_price numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_payload jsonb; v_result jsonb; v_existing jsonb;
begin
 if p_request_id is null then raise exception 'PEDIDO_OBRIGATORIO' using errcode='22023'; end if;
 v_payload := jsonb_build_object('product',p_product_id,'variant',p_variant_id,'size',p_size,'alias',p_alias,'price',p_price);
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select payload,result into v_existing,v_result from bigonze_private.reservation_requests where request_id=p_request_id;
 if found then
   if v_existing<>v_payload then raise exception 'PEDIDO_JA_UTILIZADO' using errcode='22023'; end if;
   return v_result;
 end if;
 if not exists(select 1 from public.merch_products where id::text=p_product_id and slug like 'bigonze-%' and price=p_price) then raise exception 'PRODUTO_OU_PRECO_ALTERADO' using errcode='22023'; end if;
 v_result:=public.create_public_merch_reservation(p_product_id,p_product_name,p_variant_id,p_size,p_alias,p_price);
 insert into bigonze_private.reservation_requests(request_id,payload,result) values(p_request_id,v_payload,v_result);
 return v_result;
end $$;
revoke all on function public.reserve_bigonze_unit(uuid,text,text,text,text,text,numeric) from public;
grant execute on function public.reserve_bigonze_unit(uuid,text,text,text,text,text,numeric) to anon,authenticated;
commit;