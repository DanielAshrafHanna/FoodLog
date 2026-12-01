-- Run only in a dedicated empty local database. All fixtures and DDL roll back.
\set ON_ERROR_STOP on
begin;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;

create schema if not exists auth;
create schema if not exists private;

create table auth.users (id uuid primary key, email text, approved boolean);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select jsonb_build_object('email', coalesce(current_setting('request.jwt.claim.email', true), ''))
$$;
create function public.is_approved_editor() returns boolean language sql stable security definer as $$
  select coalesce((select approved from auth.users where id = auth.uid()), false)
$$;

create table private.save_operation_receipts (
  operation_id uuid primary key,
  actor_id uuid not null,
  actor_email text not null,
  entity_type text not null,
  entity_id uuid not null
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  name text not null,
  location text not null default '',
  cuisine text not null default '',
  playlist text not null default '',
  playlists text[] not null default '{}',
  price text not null default '$$',
  maps text not null default '',
  notes text not null default '',
  visited text[] not null default '{}',
  cover_photo_id uuid,
  additional_locations jsonb not null default '[]'::jsonb,
  import_batch_id uuid,
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  deleted_at timestamptz
);

create table public.restaurant_photos (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id),
  photo_path text not null
);

create table public.restaurant_ratings (
  restaurant_id uuid not null references public.restaurants(id),
  rater_email text not null,
  rater_name text not null default '',
  rating numeric(2,1) not null,
  notes text not null default '',
  deleted_at timestamptz,
  deleted_by text,
  primary key (restaurant_id, rater_email)
);

create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id),
  user_id uuid,
  name text not null,
  rating numeric(2,1) not null default 0,
  liked_by text[] not null default '{}',
  notes text not null default '',
  photo_path text not null default '',
  cover_photo_id uuid,
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  deleted_at timestamptz
);

create table public.dish_photos (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid not null references public.dishes(id),
  photo_path text not null
);

create table public.dish_ratings (
  dish_id uuid not null references public.dishes(id),
  rater_email text not null,
  rater_name text not null default '',
  rating numeric(2,1) not null,
  notes text not null default '',
  deleted_at timestamptz,
  deleted_by text,
  primary key (dish_id, rater_email)
);

grant usage on schema auth, public, private to anon, authenticated;
grant select, insert, update on public.restaurants, public.dishes, public.dish_ratings, public.restaurant_ratings, public.restaurant_photos, public.dish_photos to authenticated;
grant select, insert on private.save_operation_receipts to authenticated;

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001', 'editor@example.com', true);
insert into public.restaurants (id, user_id, name) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000001', 'Synthetic Place');
insert into public.dishes (id, restaurant_id, user_id, name) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000001', 'Legacy Dish');

\ir ../migrations/20261202000000_dish_verdict.sql

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.email', 'editor@example.com', true);

-- 1. Legacy dish defaults to empty verdict.
do $$ begin
  if (select verdict from public.dishes where id = '22222222-2222-2222-2222-222222222222') <> '' then
    raise exception 'Legacy dish verdict should default to empty string';
  end if;
end $$;

-- 2. Creating a dish with must_order stores verdict cleanly.
select public.save_dish_reliably(
  'a2000000-0000-4000-8000-000000000001',
  '11111111-1111-1111-1111-111111111111',
  '33333333-3333-3333-3333-333333333333',
  jsonb_build_object('name', 'Sizzling Eggplant', 'verdict', 'must_order', 'updated_by', 'Dany'),
  4.5, 'Amazing', true
);

do $$ begin
  if (select verdict from public.dishes where id = '33333333-3333-3333-3333-333333333333') <> 'must_order' then
    raise exception 'Created dish verdict was not stored';
  end if;
end $$;

-- 3. Older client update without verdict key preserves existing verdict.
select public.save_dish_reliably(
  'a2000000-0000-4000-8000-000000000002',
  '11111111-1111-1111-1111-111111111111',
  '33333333-3333-3333-3333-333333333333',
  jsonb_build_object('name', 'Sizzling Eggplant', 'updated_by', 'Dany'),
  4.5, 'Still amazing', false
);

do $$ begin
  if (select verdict from public.dishes where id = '33333333-3333-3333-3333-333333333333') <> 'must_order' then
    raise exception 'Legacy client update overwrote verdict';
  end if;
end $$;

-- 4. Updating verdict to solid and rejecting invalid values.
select public.save_dish_reliably(
  'a2000000-0000-4000-8000-000000000003',
  '11111111-1111-1111-1111-111111111111',
  '33333333-3333-3333-3333-333333333333',
  jsonb_build_object('name', 'Sizzling Eggplant', 'verdict', 'solid', 'updated_by', 'Dany'),
  4.5, 'Solid', false
);

do $$ begin
  if (select verdict from public.dishes where id = '33333333-3333-3333-3333-333333333333') <> 'solid' then
    raise exception 'Updated dish verdict did not persist';
  end if;
  begin
    perform public.save_dish_reliably(
      'a2000000-0000-4000-8000-000000000004',
      '11111111-1111-1111-1111-111111111111',
      '33333333-3333-3333-3333-333333333333',
      jsonb_build_object('name', 'Sizzling Eggplant', 'verdict', 'invalid_tag', 'updated_by', 'Dany'),
      4.5, '', false
    );
    raise exception 'Invalid verdict should have been rejected';
  exception when raise_exception then
    if sqlerrm = 'Invalid verdict should have been rejected' then raise; end if;
  end;
end $$;

-- 5. Batch import preserves valid verdict and sanitizes invalid values.
select public.import_foodlog_batch(
  'b2000000-0000-4000-8000-000000000001',
  jsonb_build_array(
    jsonb_build_object(
      'name', 'Imported Bistro',
      'location', 'Maadi',
      'cuisine', 'Chinese',
      'dishes', jsonb_build_array(
        jsonb_build_object('name', 'Imported Skip', 'verdict', 'skip'),
        jsonb_build_object('name', 'Imported Bad', 'verdict', 'bogus')
      )
    )
  )
);

do $$ begin
  if (select verdict from public.dishes where name = 'Imported Skip') <> 'skip' then
    raise exception 'Imported verdict skip not stored';
  end if;
  if (select verdict from public.dishes where name = 'Imported Bad') <> '' then
    raise exception 'Invalid imported verdict was not sanitized';
  end if;
end $$;

rollback;
