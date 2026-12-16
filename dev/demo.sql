-- Приклади лише для локального стенда: покупці, продажі й торги.
-- Вхід в адмінку:  admin@local.test  / demo-admin  (власник платформи)
--                  owner@local.test  / demo-owner  (власник цього сайту)
-- Вхід на сайт:    olena@local.test  / demo-olena  (підтверджена)
--                  petro@local.test  / demo-petro  (підтверджений)
--                  nova@local.test   / demo-nova0  (ще не підтверджена)

insert into auth.users (email, pass) values ('admin@local.test', 'demo-admin'), ('owner@local.test', 'demo-owner');
insert into public.profiles (user_id, site_id, role) select id, null, 'admin' from auth.users where email = 'admin@local.test';
insert into public.profiles (user_id, site_id, role)
select u.id, s.id, 'owner' from auth.users u, public.sites s where u.email = 'owner@local.test' and s.slug = 'znachky';

update public.sites set site_url = 'http://localhost:3025' where slug = 'znachky';

do $$
declare
  s bigint := (select id from sites where slug = 'znachky');
  s1 bigint := (select id from items where collection = 'series' and title = 'Княгиня Ольга');
  s2 bigint := (select id from items where collection = 'series' and title = 'Герби давніх земель');
  kyiv text := to_char(now() at time zone 'Europe/Kyiv' - interval '3 days', 'YYYY-MM-DD') || 'T12:00';
  soon text := to_char(now() at time zone 'Europe/Kyiv' + interval '9 days', 'YYYY-MM-DD') || 'T12:00';
  r jsonb; c1 bigint; c2 bigint; c bigint; n int; i int; l record; a int;
  fam text[] := array['Бондар','Коваль','Мельник','Ткачук','Гнатюк','Савчук','Кравець','Лисенко','Мороз','Поліщук'];
  nam text[] := array['Ірина','Андрій','Марія','Тарас','Оксана','Юрій','Надія','Роман','Леся','Богдан'];
begin
  update items set price = '690', extra = extra || jsonb_build_object('starts_at', kyiv) where id = s1; -- ціна лише для стенда
  update items set extra = extra || jsonb_build_object('starts_at', soon) where id = s2;

  perform zn_register('znachky', '{"email":"olena@local.test","password":"demo-olena","phone":"0671112233","last":"Шевчук","first":"Олена","middle":"Ігорівна"}');
  perform zn_register('znachky', '{"email":"petro@local.test","password":"demo-petro","phone":"0502223344","last":"Гончар","first":"Петро","middle":"Васильович"}');
  perform zn_register('znachky', '{"email":"nova@local.test","password":"demo-nova0","phone":"0933334455","last":"Руденко","first":"Нова","middle":""}');
  update zn_customers set verified_at = now(), verified_via = 'manual' where email in ('olena@local.test', 'petro@local.test');

  insert into zn_lots (site_id, series_id, num, start_price, step, starts_at, ends_at)
  select s, s1, x.num, x.start, x.step, now() - interval '3 days', date_trunc('minute', now()) + make_interval(hours => 20 + (x.num % 7) * 9, mins => x.num % 50)
    from (values (1, 3000, 200), (7, 2500, 200), (10, 1000, 100), (20, 1000, 100), (50, 1500, 100), (77, 1800, 100), (100, 2000, 100), (111, 2200, 200),
                 (200, 1500, 100), (222, 2000, 100), (300, 1800, 100)) as x(num, start, step);

  -- 118 проданих значків і 12 відкладених
  for i in 1 .. 130 loop
    insert into zn_customers (site_id, email, phone, last_name, first_name, verified_at, verified_via, created_at)
    values (s, 'demo' || i || '@local.test', '38050' || lpad((1000000 + i * 37)::text, 7, '0'), fam[1 + i % 10], nam[1 + (i / 10) % 10],
            now() - interval '5 days', 'manual', now() - interval '6 days') returning id into c;
    select g into n from generate_series(1, 300) g
     where not exists (select 1 from zn_lots q where q.series_id = s1 and q.num = g)
       and not exists (select 1 from zn_orders q where q.series_id = s1 and q.num = g) order by random() limit 1;
    insert into zn_orders (site_id, ref, customer_id, kind, series_id, num, title, amount, status, pay_until, paid_at, ship, ttn, created_at)
    values (s, zn_ref(s, 'S'), c, 'series', s1, n, 'Княгиня Ольга', 690,
            case when i > 118 then 'wait' when i > 100 then 'paid' when i > 70 then 'sent' else 'done' end,
            now() + interval '20 hours', case when i <= 118 then now() - interval '2 days' end,
            case when i % 9 = 0 then '{}' else '{"by":"np","to":"branch","city":"Львів","place":"Відділення 12","comment":""}'::jsonb end,
            case when i <= 100 then '2045' || lpad((i * 7919)::text, 10, '0') else '' end,
            now() - make_interval(hours => 70 - i / 2));
  end loop;

  -- ставки від різних покупців
  for l in select * from zn_lots where series_id = s1 order by num loop
    a := l.start_price;
    for i in 1 .. (case when l.num in (1, 7) then 9 when l.num in (111, 100) then 5 when l.num in (20, 50) then 0 else 2 end) loop
      select id into c from zn_customers where email = 'demo' || (1 + (l.num * 13 + i * 5) % 40) || '@local.test';
      insert into zn_bids (lot_id, customer_id, amount, at) values (l.id, c, a, now() - make_interval(hours => 60 - i * 5, mins => l.num % 37));
      update zn_lots set price = a, leader_id = c, bids = bids + 1 where id = l.id;
      a := a + l.step * (1 + i % 3);
    end loop;
  end loop;

  perform zn_request('znachky', null, (select id from items where collection = 'services' and extra ->> 'catkey' = 'badge'),
    jsonb_build_object('qty', 150, 'w', 25, 'h', 25, 'opts', (select jsonb_agg(id) from items where collection = 'svc_opts' and extra ->> 'svc' = 'badge'
      and title in ('Латунь', 'Лиття', 'Нікель', 'Холодна', 'Цанга'))),
    '{"name":"Ганна Литвин","phone":"0675556677","email":"kafedra@local.test","org":"Університет, кафедра історії","note":"Значки для випускників 2027 року, потрібні до червня."}');
  perform zn_request('znachky', null, (select id from items where collection = 'services' and extra ->> 'catkey' = 'other'), '{}',
    '{"name":"Сергій","phone":"0998887766","note":"Потрібна табличка на двері, метал, приблизно 20 на 10 см."}');
end $$;
