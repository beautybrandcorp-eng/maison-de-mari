-- Maison De Mari: таблицы админки в ТОМ ЖЕ проекте Supabase, что у BeautyBrand.
-- Свои таблицы с приставкой mdm_, права — через общие public.admins / public.is_admin() / public.my_name()
-- (они уже созданы admin.sql BeautyBrand): в админку Maison входят те же сотрудницы своими логинами.
--
-- Как выполнить: Supabase → SQL Editor → New query → вставить весь файл → Run. Повторный запуск безопасен.
-- Таблицы BeautyBrand этот файл не трогает.

-- ——— сотрудницы и проверка «это админ?» ———
-- Обычно они уже есть (admin.sql BeautyBrand) — тогда блок ничего не меняет.
-- Если базы BeautyBrand нет (новый пустой проект) — создаются здесь, чтобы файл работал и сам по себе.
create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  name     text not null check (char_length(name) between 1 and 40)
);
alter table public.admins enable row level security;
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'is_admin' and p.pronargs = 0) then
    execute $f$
      create function public.is_admin() returns boolean
      language sql stable security definer set search_path = public as
      'select exists (select 1 from public.admins where user_id = auth.uid())'
    $f$;
    grant execute on function public.is_admin() to anon, authenticated;
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'my_name' and p.pronargs = 0) then
    execute $f$
      create function public.my_name() returns text
      language sql stable security definer set search_path = public as
      'select name from public.admins where user_id = auth.uid()'
    $f$;
    grant execute on function public.my_name() to authenticated;
  end if;
end $$;

-- ——— заказы из корзины сайта ———
create table if not exists public.mdm_orders (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  code        text check (char_length(code) <= 40),           -- номер заказа MDM-251211-4821
  name        text not null check (char_length(name) between 1 and 80),
  phone       text not null check (char_length(phone) between 5 and 30),
  address     text check (char_length(address) <= 300),
  comment     text check (char_length(comment) <= 1000),
  items       jsonb not null,                                  -- [{slug, name, label, qty, price}]
  total       bigint not null check (total >= 0),
  status      text not null default 'new'
              check (status in ('new', 'confirmed', 'ready', 'done', 'cancelled')),
  note        text check (char_length(note) <= 1000),          -- заметка менеджера
  updated_by  text,
  updated_at  timestamptz
);
create index if not exists mdm_orders_created on public.mdm_orders (created_at desc);
alter table public.mdm_orders enable row level security;

-- посетитель может только отправить новый заказ; читать заказы не может
drop policy if exists "mdm_orders: submit" on public.mdm_orders;
create policy "mdm_orders: submit" on public.mdm_orders
  for insert to anon, authenticated
  with check (status = 'new' and note is null and updated_by is null);
drop policy if exists "mdm_orders: admin read" on public.mdm_orders;
create policy "mdm_orders: admin read" on public.mdm_orders
  for select to authenticated using (public.is_admin());
drop policy if exists "mdm_orders: admin update" on public.mdm_orders;
create policy "mdm_orders: admin update" on public.mdm_orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert on public.mdm_orders to anon, authenticated;
grant select, update on public.mdm_orders to authenticated;

-- ——— ароматы: правки цен и наличия + новые ароматы, которых ещё нет в коде сайта ———
-- extra = false: строка только меняет аромат с сайта (slug тот же): цены распива, «нет в наличии», цена флакона.
-- extra = true: новый аромат целиком (бренд, название, описание, фото, цены).
create table if not exists public.mdm_aromas (
  slug        text primary key check (slug ~ '^[a-z0-9-]{2,80}$'),
  extra       boolean not null default false,
  brand       text check (char_length(brand) <= 80),
  name        text check (char_length(name) <= 120),
  description text check (char_length(description) <= 1000),
  image       text check (char_length(image) <= 500),
  variants    jsonb,                                           -- [{label: "5 ml", price: 225000}, …]
  bottle      text check (char_length(bottle) <= 120),         -- «100 ml — 550 $»
  sold_out    boolean not null default false,
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_by  text,
  updated_at  timestamptz
);
alter table public.mdm_aromas enable row level security;
drop policy if exists "mdm_aromas: read published" on public.mdm_aromas;
create policy "mdm_aromas: read published" on public.mdm_aromas
  for select to anon, authenticated using (published or public.is_admin());
drop policy if exists "mdm_aromas: admin write" on public.mdm_aromas;
create policy "mdm_aromas: admin write" on public.mdm_aromas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.mdm_aromas to anon, authenticated;
grant insert, update, delete on public.mdm_aromas to authenticated;

-- ——— уведомления и акции (колокольчик в шапке сайта) ———
create table if not exists public.mdm_news (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  tag         text not null default 'Новость' check (char_length(tag) <= 30),
  title       text not null check (char_length(title) between 1 and 120),
  text        text not null default '' check (char_length(text) <= 600),
  img         text check (char_length(img) <= 500),
  href        text check (char_length(href) <= 500),
  published   boolean not null default true,
  updated_by  text,
  updated_at  timestamptz
);
create index if not exists mdm_news_created on public.mdm_news (created_at desc);
alter table public.mdm_news enable row level security;
drop policy if exists "mdm_news: read published" on public.mdm_news;
create policy "mdm_news: read published" on public.mdm_news
  for select to anon, authenticated using (published or public.is_admin());
drop policy if exists "mdm_news: admin write" on public.mdm_news;
create policy "mdm_news: admin write" on public.mdm_news
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.mdm_news to anon, authenticated;
grant insert, update, delete on public.mdm_news to authenticated;

-- ——— события для аналитики: открыли аромат, положили в корзину, в избранное, поиск ———
-- без имён и телефонов: только что и когда
create table if not exists public.mdm_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('view', 'cart', 'fav', 'search')),
  slug        text check (char_length(slug) <= 120)
);
create index if not exists mdm_events_created on public.mdm_events (created_at desc);
alter table public.mdm_events enable row level security;
drop policy if exists "mdm_events: insert" on public.mdm_events;
create policy "mdm_events: insert" on public.mdm_events
  for insert to anon, authenticated with check (true);
drop policy if exists "mdm_events: admin read" on public.mdm_events;
create policy "mdm_events: admin read" on public.mdm_events
  for select to authenticated using (public.is_admin());
grant insert on public.mdm_events to anon, authenticated;
grant select on public.mdm_events to authenticated;

-- ——— кто из сотрудниц менял: имя ставится само ———
create or replace function public.mdm_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := public.my_name();
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.mdm_stamp() from public, anon, authenticated;

-- ——— чеки: обмен и возврат по номеру заказа (раздел «Чеки» в админке) ———
alter table public.mdm_orders add column if not exists after_sale text check (after_sale in ('exchange', 'refund'));
alter table public.mdm_orders add column if not exists after_sale_note text check (char_length(after_sale_note) <= 1000);
alter table public.mdm_orders add column if not exists after_sale_at timestamptz;
alter table public.mdm_orders add column if not exists after_sale_by text;
create index if not exists mdm_orders_code on public.mdm_orders (code);
-- посетитель не может прислать заказ с готовой отметкой обмена
drop policy if exists "mdm_orders: submit" on public.mdm_orders;
create policy "mdm_orders: submit" on public.mdm_orders
  for insert to anon, authenticated
  with check (status = 'new' and note is null and updated_by is null and after_sale is null and after_sale_by is null);

-- когда и кто сохранила заметку менеджера (ставит триггер ниже; посетитель их прислать не может)
alter table public.mdm_orders add column if not exists note_at timestamptz;
alter table public.mdm_orders add column if not exists note_by text;
drop policy if exists "mdm_orders: submit" on public.mdm_orders;
create policy "mdm_orders: submit" on public.mdm_orders
  for insert to anon, authenticated
  with check (status = 'new' and note is null and note_at is null and note_by is null and updated_by is null and after_sale is null and after_sale_by is null);

-- кто менял заказ и кто оформил обмен или возврат
create or replace function public.mdm_orders_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := public.my_name();
  new.updated_at := now();
  if new.after_sale is distinct from old.after_sale then
    new.after_sale_by := case when new.after_sale is null then null else public.my_name() end;
  end if;
  -- заметка менеджера: когда и кто сохранила (показывается в заказе под чеком)
  if new.note is distinct from old.note then
    new.note_at := case when new.note is null then null else now() end;
    new.note_by := case when new.note is null then null else public.my_name() end;
  end if;
  return new;
end $$;
revoke execute on function public.mdm_orders_stamp() from public, anon, authenticated;
drop trigger if exists mdm_orders_stamp on public.mdm_orders;
create trigger mdm_orders_stamp before update on public.mdm_orders for each row execute function public.mdm_orders_stamp();

-- кто добавил аромат (ставится один раз) и кто правил последней
alter table public.mdm_aromas add column if not exists created_by text;
create or replace function public.mdm_aromas_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := public.my_name();
  else
    new.created_by := old.created_by;
  end if;
  new.updated_by := public.my_name();
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.mdm_aromas_stamp() from public, anon, authenticated;
drop trigger if exists mdm_aromas_stamp on public.mdm_aromas;
create trigger mdm_aromas_stamp before insert or update on public.mdm_aromas for each row execute function public.mdm_aromas_stamp();
drop trigger if exists mdm_news_stamp on public.mdm_news;
create trigger mdm_news_stamp before insert or update on public.mdm_news for each row execute function public.mdm_stamp();

-- ——— фото новых ароматов и акций: публичная папка, загружают только сотрудницы ———
insert into storage.buckets (id, name, public)
values ('mdm-images', 'mdm-images', true)
on conflict (id) do update set public = true;
drop policy if exists "mdm-images: admin write" on storage.objects;
create policy "mdm-images: admin write" on storage.objects
  for all to authenticated
  using (bucket_id = 'mdm-images' and public.is_admin())
  with check (bucket_id = 'mdm-images' and public.is_admin());

-- ——— отзывы об ароматах (раздел «Отзывы» в админке) ———
-- посетитель может только прислать отзыв «на проверке»; на сайте видны только опубликованные
create table if not exists public.mdm_reviews (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  slug          text not null check (char_length(slug) between 1 and 120),   -- аромат
  name          text not null check (char_length(name) between 1 and 60),
  rating        smallint not null check (rating between 1 and 5),
  text          text not null check (char_length(text) between 3 and 1500),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  moderated_by  text,
  moderated_at  timestamptz
);
create index if not exists mdm_reviews_slug on public.mdm_reviews (slug, created_at desc) where status = 'approved';
alter table public.mdm_reviews enable row level security;
drop policy if exists "mdm_reviews: read" on public.mdm_reviews;
create policy "mdm_reviews: read" on public.mdm_reviews
  for select to anon, authenticated using (status = 'approved' or public.is_admin());
drop policy if exists "mdm_reviews: submit" on public.mdm_reviews;
create policy "mdm_reviews: submit" on public.mdm_reviews
  for insert to anon, authenticated with check (status = 'pending' and moderated_by is null);
drop policy if exists "mdm_reviews: admin moderate" on public.mdm_reviews;
create policy "mdm_reviews: admin moderate" on public.mdm_reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "mdm_reviews: admin delete" on public.mdm_reviews;
create policy "mdm_reviews: admin delete" on public.mdm_reviews
  for delete to authenticated using (public.is_admin());
grant select, insert on public.mdm_reviews to anon, authenticated;
grant update, delete on public.mdm_reviews to authenticated;

-- кто проверил отзыв
create or replace function public.mdm_reviews_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.moderated_by := public.my_name();
    new.moderated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.mdm_reviews_stamp() from public, anon, authenticated;
drop trigger if exists mdm_reviews_stamp on public.mdm_reviews;
create trigger mdm_reviews_stamp before update on public.mdm_reviews for each row execute function public.mdm_reviews_stamp();

-- ——— сотрудницы: те же три аккаунта, что в BeautyBrand (почты — как в src/components/admin/staff.tsx) ———
-- Аккаунты создаются в Supabase → Authentication → Users (почта + пароль, «Auto Confirm User»).
-- Если staff.sql BeautyBrand уже выполнялся — строка ничего не меняет.
insert into public.admins (user_id, name)
select u.id, s.name
from (values
  ('malika@beautybrand.uz', 'Малика'),
  ('dilnoza@beautybrand.uz', 'Дилноза'),
  ('sevara@beautybrand.uz', 'Севара')
) as s (email, name)
join auth.users u on lower(u.email) = s.email
on conflict (user_id) do update set name = excluded.name;
