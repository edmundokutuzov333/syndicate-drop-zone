begin;
do $$ declare t text; pol text; predicate text; admin_check text := '(select public.current_admin_role()) in (''OWNER'',''ADMIN'',''EDITOR'')'; begin
for t,pol,predicate in select * from (values
 ('bigonze_artists','public_artists','status=''published'''),
 ('bigonze_artist_releases','public_releases','status=''published'' and exists(select 1 from public.bigonze_artists a where a.id=artist_id and a.status=''published'')'),
 ('bigonze_artist_status','public_presence','exists(select 1 from public.bigonze_artists a where a.id=artist_id and a.status=''published'')'),
 ('bigonze_gallery_items','public_gallery','status=''published''')) x(t,pol,predicate) loop
 execute format('drop policy admin_manage on public.%I',t);
 execute format('alter policy %I on public.%I to anon using (%s)',pol,t,predicate);
 execute format('create policy authenticated_read on public.%I for select to authenticated using ((%s) or (%s))',t,admin_check,predicate);
 execute format('create policy admin_insert on public.%I for insert to authenticated with check (%s)',t,admin_check);
 execute format('create policy admin_update on public.%I for update to authenticated using (%s) with check (%s)',t,admin_check,admin_check);
 execute format('create policy admin_delete on public.%I for delete to authenticated using (%s)',t,admin_check);
end loop; end $$;
commit;