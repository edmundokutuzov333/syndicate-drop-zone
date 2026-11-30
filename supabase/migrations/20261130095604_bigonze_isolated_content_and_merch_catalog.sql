begin;
create table public.bigonze_artists (like public.artists including all);
alter table public.bigonze_artists alter column studio set default '', alter column presence set default '';
create table public.bigonze_artist_releases (like public.artist_releases including all);
alter table public.bigonze_artist_releases add foreign key (artist_id) references public.bigonze_artists(id) on delete cascade;
create table public.bigonze_artist_status (like public.artist_status including all);
alter table public.bigonze_artist_status add foreign key (artist_id) references public.bigonze_artists(id) on delete cascade;
create table public.bigonze_gallery_items (like public.gallery_items including all);
alter table public.bigonze_gallery_items add column youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$'), add column external_reference boolean not null default false, add column reference_day integer check (reference_day between 1 and 5);
alter table public.bigonze_gallery_items add foreign key (media_asset_id) references public.media_assets(id) on delete set null, add foreign key (poster_media_asset_id) references public.media_assets(id) on delete set null;
do $$ declare t text; begin foreach t in array array['bigonze_artists','bigonze_artist_releases','bigonze_artist_status','bigonze_gallery_items'] loop
execute format('alter table public.%I enable row level security',t);
execute format('grant select on public.%I to anon,authenticated',t);
execute format('grant insert,update,delete on public.%I to authenticated',t);
execute format('create policy admin_manage on public.%I for all to authenticated using ((select public.current_admin_role()) in (''OWNER'',''ADMIN'',''EDITOR'')) with check ((select public.current_admin_role()) in (''OWNER'',''ADMIN'',''EDITOR''))',t);
end loop; end $$;
create policy public_artists on public.bigonze_artists for select to anon,authenticated using (status='published');
create policy public_releases on public.bigonze_artist_releases for select to anon,authenticated using (status='published' and exists(select 1 from public.bigonze_artists a where a.id=artist_id and a.status='published'));
create policy public_presence on public.bigonze_artist_status for select to anon,authenticated using (exists(select 1 from public.bigonze_artists a where a.id=artist_id and a.status='published'));
create policy public_gallery on public.bigonze_gallery_items for select to anon,authenticated using (status='published');
alter publication supabase_realtime add table public.bigonze_artist_status;
insert into public.bigonze_artists(slug,code,name,photo_url,spotify_artist_id,role,studio,presence,position,status) values
('kiba','SDT-01','Kiba The Seven','/artists/bigonze/kiba.jpg','4NGDH7MvxCOfKjmApOFDZg','','','',1,'published'),
('akon-g','SDT-02','Akon G','/artists/bigonze/akon-g.jpg','6L8aNVivrdfOvgbptgP0Fw','','','',2,'published'),
('purpleswagg','SDT-03','Purpleswagg','/artists/bigonze/purpleswagg.png','5auZPL7y0Mm71JtWkMwX3I','','','',3,'published'),
('yung-mypro','SDT-04','Yung Mypro','/artists/bigonze/yung-mypro.jpg','5JcRH3XbL0tnMKcH4nEbpP','','','',4,'published'),
('huo','SDT-05','Huo','/artists/bigonze/huo.png','4G8yghQ6IJiljVqrdKyjGv','','','',5,'published'),
('valentino-de-la-vega','SDT-06','Valentino De La Vega','/artists/bigonze/valentino-de-la-vega.jpeg','1O48WCuq5mTat7fN2YVhdv','','','',6,'published'),
('djimetta','SDT-07','Djimetta','/artists/bigonze/djimetta.jpeg','1v1FKWoa3qc7TZBySi0eCW','','','',7,'published'),
('king-cizzy','SDT-08','King Cizzy','/artists/bigonze/king-cizzy.jpeg','3ZTBddrm597Yp0BM5aLLUN','','','',8,'published'),
('emmvr','SDT-09','EMMVR','/artists/bigonze/emmvr.png','4NRTBluAEQVhhSOA5yinWI','','','',9,'published'),
('konfuzo','SDT-10','Konfuzo','/artists/bigonze/konfuzo.jpg','1hv8A6A7fp40jTiuT3epeI','','','',10,'published'),
('nicko-journey','SDT-11','Nicko Journey','/artists/bigonze/nicko-journey.jpeg','1GonFrL9AhBv15ff62TujL','','','',11,'published'),
('viper-toy','SDT-12','Viper Toy','/artists/bigonze/viper-toy.jpg','4m1HnLrEVwPmAfNbSFdtzE','','','',12,'published'),
('smoller','SDT-13','$MOLLER','/artists/bigonze/smoller.jpg','46JMvSS4xWUrWtQ3zdMBnh','','','',13,'published'),
('inf8m8us','SDT-14','INF8M8US','/artists/bigonze/inf8m8us.jpg','3fJup9FWdh2kk2RVQ5BO9N','','','',14,'published'),
('junior-loukinho','SDT-15','Júnior LOukinho','/artists/bigonze/junior-loukinho.jpeg','5vixQE3oqMHYXM3AhjeWmK','','','',15,'published'),
('bruno-the-goat','SDT-16','Bruno The Goat','/__l5e/assets-v1/e2b96ec6-5924-44ba-8061-c168f64e134e/a03.jpg','0ZOd9IlBNOIDPKIYUKkPHp','','','',16,'published'),
('kong-v12','SDT-17','KongV12','/__l5e/assets-v1/dcfd0297-cf1d-4909-878c-e565fe7cc304/a02.jpg','78YVPqfXcElqqfwbR1Egus','','','',17,'published');
insert into public.bigonze_artist_releases(artist_id,position,title,youtube_id,status)
select a.id,v.position,v.title,v.youtube_id,'published' from (values
('kiba',1,'Lançamento 01','gwFxtW3MU7M'),
('kiba',2,'Lançamento 02','VyFhDAJapmQ'),
('kiba',3,'Lançamento 03','pwLY3lkuLnA'),
('akon-g',1,'Lançamento 01','euRvAn-4GAw'),
('akon-g',2,'Lançamento 02','a0mmGMZpMf8'),
('akon-g',3,'Lançamento 03','uTfo5hknnCg'),
('purpleswagg',1,'Lançamento 01','gBj7bB1yKSU'),
('purpleswagg',2,'Lançamento 02','BUY77ytq3rU'),
('purpleswagg',3,'Lançamento 03','ifPrby4G2X4'),
('yung-mypro',1,'Lançamento 01','HtZfa4eF6p8'),
('yung-mypro',2,'Lançamento 02','lOuuMd14x_k'),
('yung-mypro',3,'Lançamento 03','Pw75OyI-rtY'),
('huo',1,'Lançamento 01','ifPrby4G2X4'),
('huo',2,'Lançamento 02','OihgxkvqalU'),
('huo',3,'Lançamento 03','xJoKXnznT7Y'),
('valentino-de-la-vega',1,'Lançamento 01','Qq7KL9vWHdg'),
('valentino-de-la-vega',2,'Lançamento 02','xpy4nMXbXrs'),
('valentino-de-la-vega',3,'Lançamento 03','gO9kpH2I-yM'),
('djimetta',1,'Lançamento 01','a0mmGMZpMf8'),
('djimetta',2,'Lançamento 02','iI6Y1yc37gI'),
('djimetta',3,'Lançamento 03','P4kQlL3kzoo'),
('king-cizzy',1,'Lançamento 01','7sGCfOTFjrI'),
('king-cizzy',2,'Lançamento 02','5iILBOzzlWA'),
('king-cizzy',3,'Lançamento 03','NHHYfsD9cWo'),
('emmvr',1,'Lançamento 01','N5vdJx5kdvc'),
('emmvr',2,'Lançamento 02','OWKlHEbSHnA'),
('emmvr',3,'Lançamento 03','GMNdAHfxCog'),
('konfuzo',1,'Lançamento 01','GXrV80XWUrQ'),
('konfuzo',2,'Lançamento 02','nzDNMTkcVAA'),
('konfuzo',3,'Lançamento 03','px_x-VCkyJ0'),
('nicko-journey',1,'Lançamento 01','SVNcMVL_7YM'),
('nicko-journey',2,'Lançamento 02','nS3375Di7oY'),
('nicko-journey',3,'Lançamento 03','9Gw3oDnoHAU'),
('viper-toy',1,'Lançamento 01','gddQQmTBoF8'),
('viper-toy',2,'Lançamento 02','ty43rm7CCLQ'),
('viper-toy',3,'Lançamento 03','zJrB8VNOmi0'),
('smoller',1,'Lançamento 01','xKpZgj_slyY'),
('smoller',2,'Lançamento 02','0_JAFqvqiR8'),
('smoller',3,'Lançamento 03','cQaOPceGnQg'),
('inf8m8us',1,'Lançamento 01','2NgmS_iWvas'),
('inf8m8us',2,'Lançamento 02','DBeEiQKjf_w'),
('inf8m8us',3,'Lançamento 03','Qr8IJ4UCL4s'),
('junior-loukinho',1,'Lançamento 01','Ya84sb6oY18'),
('junior-loukinho',2,'Lançamento 02','5pf__dPKDDU'),
('junior-loukinho',3,'Lançamento 03','v5zBju-bOvI'),
('bruno-the-goat',1,'Lançamento 01','UNRJZB2sd7o'),
('bruno-the-goat',2,'Lançamento 02','RvPESv5C8I0'),
('bruno-the-goat',3,'Lançamento 03','QKFQmEvAzKA'),
('kong-v12',1,'Lançamento 01','KJKkbNXcqfE'),
('kong-v12',2,'Lançamento 02','9a5hsYvddSw'),
('kong-v12',3,'Lançamento 03','TpPc2dIKcKY')) v(slug,position,title,youtube_id) join public.bigonze_artists a on a.slug=v.slug;
insert into public.bigonze_gallery_items(slug,type,url,poster_url,alt,caption,tag,roll,day,timecode,ratio,downloadable,position,status,youtube_id,external_reference,reference_day) values
('reference-04','video','https://www.youtube.com/watch?v=FpXF67LnplE','https://i.ytimg.com/vi/FpXF67LnplE/hqdefault.jpg','Referência audiovisual 04','ARQUIVO 04','CABINE','CABINE',1,'','4:3',false,1,'published','FpXF67LnplE',true,1),
('reference-10','video','https://www.youtube.com/watch?v=7L8FGsFQT70','https://i.ytimg.com/vi/7L8FGsFQT70/hqdefault.jpg','Referência audiovisual 10','ARQUIVO 10','ESTAMPA','ESTAMPA',1,'','4:3',false,2,'published','7L8FGsFQT70',true,1),
('reference-03','video','https://www.youtube.com/watch?v=ZhLM39V2ECg','https://i.ytimg.com/vi/ZhLM39V2ECg/hqdefault.jpg','Referência audiovisual 03','ARQUIVO 03','BEAT','BEAT',1,'','4:3',false,3,'published','ZhLM39V2ECg',true,1),
('reference-01','video','https://www.youtube.com/watch?v=YG3EhWlBaoI','https://i.ytimg.com/vi/YG3EhWlBaoI/hqdefault.jpg','Referência audiovisual 01','ARQUIVO 01','VISUALIZER','VISUALIZER',1,'','4:3',false,4,'published','YG3EhWlBaoI',true,1),
('reference-08','video','https://www.youtube.com/watch?v=cvGcxExpORs','https://i.ytimg.com/vi/cvGcxExpORs/hqdefault.jpg','Referência audiovisual 08','ARQUIVO 08','LIVES','LIVES',1,'','4:3',false,5,'published','cvGcxExpORs',true,1),
('reference-11','video','https://www.youtube.com/watch?v=zED-ObA-_Dw','https://i.ytimg.com/vi/zED-ObA-_Dw/hqdefault.jpg','Referência audiovisual 11','ARQUIVO 11','ESTAMPA','ESTAMPA',1,'','4:3',false,6,'published','zED-ObA-_Dw',true,2),
('reference-07','video','https://www.youtube.com/watch?v=WW0wvj4LwuA','https://i.ytimg.com/vi/WW0wvj4LwuA/hqdefault.jpg','Referência audiovisual 07','ARQUIVO 07','BEAT','BEAT',1,'','4:3',false,7,'published','WW0wvj4LwuA',true,2),
('reference-02','video','https://www.youtube.com/watch?v=KZ-swq9BDVU','https://i.ytimg.com/vi/KZ-swq9BDVU/hqdefault.jpg','Referência audiovisual 02','ARQUIVO 02','VISUALIZER','VISUALIZER',1,'','4:3',false,8,'published','KZ-swq9BDVU',true,2),
('reference-22','video','https://www.youtube.com/watch?v=fdN6_tucmoI','https://i.ytimg.com/vi/fdN6_tucmoI/hqdefault.jpg','Referência audiovisual 22','ARQUIVO 22','LIVES','LIVES',1,'','4:3',false,9,'published','fdN6_tucmoI',true,2),
('reference-15','video','https://www.youtube.com/watch?v=Jed0HdmI47A','https://i.ytimg.com/vi/Jed0HdmI47A/hqdefault.jpg','Referência audiovisual 15','ARQUIVO 15','CABINE','CABINE',1,'','4:3',false,10,'published','Jed0HdmI47A',true,2),
('reference-19','video','https://www.youtube.com/watch?v=M9CyJ3xMPG0','https://i.ytimg.com/vi/M9CyJ3xMPG0/hqdefault.jpg','Referência audiovisual 19','ARQUIVO 19','BEAT','BEAT',1,'','4:3',false,11,'published','M9CyJ3xMPG0',true,3),
('reference-05','video','https://www.youtube.com/watch?v=Gbqa9n1XOes','https://i.ytimg.com/vi/Gbqa9n1XOes/hqdefault.jpg','Referência audiovisual 05','ARQUIVO 05','VISUALIZER','VISUALIZER',1,'','4:3',false,12,'published','Gbqa9n1XOes',true,3),
('reference-23','video','https://www.youtube.com/watch?v=F7bazd93RJk','https://i.ytimg.com/vi/F7bazd93RJk/hqdefault.jpg','Referência audiovisual 23','ARQUIVO 23','LIVES','LIVES',1,'','4:3',false,13,'published','F7bazd93RJk',true,3),
('reference-16','video','https://www.youtube.com/watch?v=I_AsDUxeHDU','https://i.ytimg.com/vi/I_AsDUxeHDU/hqdefault.jpg','Referência audiovisual 16','ARQUIVO 16','CABINE','CABINE',1,'','4:3',false,14,'published','I_AsDUxeHDU',true,3),
('reference-12','video','https://www.youtube.com/watch?v=k0FHh24bSe0','https://i.ytimg.com/vi/k0FHh24bSe0/hqdefault.jpg','Referência audiovisual 12','ARQUIVO 12','ESTAMPA','ESTAMPA',1,'','4:3',false,15,'published','k0FHh24bSe0',true,3),
('reference-06','video','https://www.youtube.com/watch?v=P7CQvheut_0','https://i.ytimg.com/vi/P7CQvheut_0/hqdefault.jpg','Referência audiovisual 06','ARQUIVO 06','VISUALIZER','VISUALIZER',1,'','4:3',false,16,'published','P7CQvheut_0',true,4),
('reference-24','video','https://www.youtube.com/watch?v=t_PsABsmkdk','https://i.ytimg.com/vi/t_PsABsmkdk/hqdefault.jpg','Referência audiovisual 24','ARQUIVO 24','LIVES','LIVES',1,'','4:3',false,17,'published','t_PsABsmkdk',true,4),
('reference-17','video','https://www.youtube.com/watch?v=UMXPAs3q_xI','https://i.ytimg.com/vi/UMXPAs3q_xI/hqdefault.jpg','Referência audiovisual 17','ARQUIVO 17','CABINE','CABINE',1,'','4:3',false,18,'published','UMXPAs3q_xI',true,4),
('reference-13','video','https://www.youtube.com/watch?v=CYp6ZOfsZM8','https://i.ytimg.com/vi/CYp6ZOfsZM8/hqdefault.jpg','Referência audiovisual 13','ARQUIVO 13','ESTAMPA','ESTAMPA',1,'','4:3',false,19,'published','CYp6ZOfsZM8',true,4),
('reference-20','video','https://www.youtube.com/watch?v=5CxxFe3Prwk','https://i.ytimg.com/vi/5CxxFe3Prwk/hqdefault.jpg','Referência audiovisual 20','ARQUIVO 20','BEAT','BEAT',1,'','4:3',false,20,'published','5CxxFe3Prwk',true,4),
('reference-25','video','https://www.youtube.com/watch?v=g9nZn_7ZPDo','https://i.ytimg.com/vi/g9nZn_7ZPDo/hqdefault.jpg','Referência audiovisual 25','ARQUIVO 25','LIVES','LIVES',1,'','4:3',false,21,'published','g9nZn_7ZPDo',true,5),
('reference-18','video','https://www.youtube.com/watch?v=FZ577Ow2fWM','https://i.ytimg.com/vi/FZ577Ow2fWM/hqdefault.jpg','Referência audiovisual 18','ARQUIVO 18','CABINE','CABINE',1,'','4:3',false,22,'published','FZ577Ow2fWM',true,5),
('reference-14','video','https://www.youtube.com/watch?v=nvBMJTzrzag','https://i.ytimg.com/vi/nvBMJTzrzag/hqdefault.jpg','Referência audiovisual 14','ARQUIVO 14','ESTAMPA','ESTAMPA',1,'','4:3',false,23,'published','nvBMJTzrzag',true,5),
('reference-21','video','https://www.youtube.com/watch?v=CF446H2jpTE','https://i.ytimg.com/vi/CF446H2jpTE/hqdefault.jpg','Referência audiovisual 21','ARQUIVO 21','BEAT','BEAT',1,'','4:3',false,24,'published','CF446H2jpTE',true,5),
('reference-09','video','https://www.youtube.com/watch?v=fvvEkicKuPo','https://i.ytimg.com/vi/fvvEkicKuPo/hqdefault.jpg','Referência audiovisual 09','ARQUIVO 09','VISUALIZER','VISUALIZER',1,'','4:3',false,25,'published','fvvEkicKuPo',true,5);
-- Existing catalogue artwork/prices. No physical stock is asserted until confirmed.
insert into public.merch_products(slug,code,name,subtitle,spec,price,currency,image_url,detail,position,status) values
('bigonze-01','01','HEAVYWEIGHT BOXY TEE','DOSSIÊ VOL. 1','260 GSM · lavagem mineral · 333 un. numeradas',249,'MZN','/merch/p1.jpg',array['Algodão penteado 260 GSM','Gola canelada 3cm','Tríptico halftone frontal','Manifesto em silk corrosão nas costas','Carimbo vermelho numerado'],1,'published'),
('bigonze-02','02','THERMAL WAFFLE LS','PAVILHÃO 808','Waffle térmico · costuras expostas · brasão bordado',319,'MZN','/merch/p2.jpg',array['Waffle térmico preto fosco','Costuras brancas invertidas','Códigos de barra nas mangas','Coordenadas do 1º camping','Brasão tom-sobre-tom'],2,'published'),
('bigonze-03','03','TACTICAL UTILITY HOODIE','O PACTO','450 GSM · silk puff · bolso com zíper selado',549,'MZN','/merch/p3.jpg',array['Moletom felpudo 450 GSM','Capuz sem cordão','Cruz gótica em silk puff','Bolso tático com zíper selado','Regras do Sindicato impressas por dentro'],3,'published'),
('bigonze-04','04','ZINE + FITA K7','CONTRABANDO','Papel jornal 90g · K7 fumê · saco antiestático',129,'MZN','/merch/p4.jpg',array['Zine papel jornal 90g','Grampos de aço aparentes','Fita K7 preta fumê','Sessões vazadas sem mixagem','Saco antiestático a vácuo'],4,'published') on conflict (slug) do nothing;
insert into public.merch_variants(product_id,sku,size,stock_total,status)
select p.id,p.slug||'-'||s.size,s.size,0,'active' from public.merch_products p cross join lateral unnest(case when p.code='04' then array['ÚNICO'] else array['P','M','G','GG','XG'] end) s(size) where p.slug like 'bigonze-%' on conflict(product_id,size) do nothing;
commit;
