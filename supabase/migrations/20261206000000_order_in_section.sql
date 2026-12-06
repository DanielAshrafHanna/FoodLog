-- Additive Order in section support (online delivery & fast food).
-- Existing restaurants remain in 'dine_in' with empty order_channels and ordered_by.
alter table public.restaurants
  add column if not exists journal_section text not null default 'dine_in',
  add column if not exists is_fast_food boolean not null default false,
  add column if not exists order_channels jsonb not null default '[]'::jsonb,
  add column if not exists ordered_by text[] not null default '{}'::text[];

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'restaurants_journal_section_check'
      and conrelid = 'public.restaurants'::regclass
  ) then
    alter table public.restaurants
      add constraint restaurants_journal_section_check
      check (journal_section in ('dine_in', 'order_in'));
  end if;
end
$$;

create index if not exists restaurants_journal_section_idx
  on public.restaurants(journal_section)
  where deleted_at is null;

create or replace function private.foodlog_validate_order_channels()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry jsonb;
  kind text;
  label text;
  val text;
  normalized jsonb := '[]'::jsonb;
  entry_count integer := 0;
begin
  if tg_op = 'UPDATE' and new.order_channels = old.order_channels then
    return new;
  end if;
  if jsonb_typeof(new.order_channels) is distinct from 'array' then
    raise exception 'Ordering methods must be an array.' using errcode = '22023';
  end if;

  for entry in select value from jsonb_array_elements(new.order_channels)
  loop
    entry_count := entry_count + 1;
    if entry_count > 10 then
      raise exception 'A place can keep at most 10 ordering methods.' using errcode = '22023';
    end if;
    if jsonb_typeof(entry) <> 'object'
       or jsonb_typeof(entry -> 'kind') is distinct from 'string'
       or jsonb_typeof(entry -> 'value') is distinct from 'string' then
      raise exception 'Each ordering method needs a kind and link or phone number.' using errcode = '22023';
    end if;
    kind := lower(trim(entry ->> 'kind'));
    label := left(trim(coalesce(entry ->> 'label', '')), 60);
    val := trim(entry ->> 'value');
    if val = '' then
      continue;
    end if;
    if kind not in ('talabat', 'elmenus', 'breadfast', 'instashop', 'website', 'whatsapp', 'instagram', 'phone', 'other') then
      raise exception 'Unsupported ordering method type.' using errcode = '22023';
    end if;
    if char_length(val) > 2048 then
      raise exception 'Ordering method link is too long.' using errcode = '22023';
    end if;
    if kind = 'phone' then
      if val !~ '^\+?[0-9][0-9 ()\.-]{2,23}$' then
        raise exception 'Enter a valid phone number or short hotline.' using errcode = '22023';
      end if;
    else
      if val !~* '^https?://[^[:space:]]+$' then
        raise exception 'Ordering links must start with https:// or http://.' using errcode = '22023';
      end if;
    end if;
    if label = '' then
      label := case kind
        when 'talabat' then 'Talabat'
        when 'elmenus' then 'Elmenus'
        when 'breadfast' then 'Breadfast'
        when 'instashop' then 'InstaShop'
        when 'website' then 'Website'
        when 'whatsapp' then 'WhatsApp'
        when 'instagram' then 'Instagram'
        when 'phone' then 'Hotline'
        else 'Order link'
      end;
    end if;
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'kind', kind,
      'label', label,
      'value', val
    ));
  end loop;

  new.order_channels := normalized;
  return new;
end;
$$;

revoke all on function private.foodlog_validate_order_channels() from public, anon, authenticated;

drop trigger if exists validate_restaurant_order_channels on public.restaurants;
create trigger validate_restaurant_order_channels
before insert or update of order_channels on public.restaurants
for each row execute function private.foodlog_validate_order_channels();

create or replace function public.save_restaurant_reliably(
  p_operation_id uuid,
  p_restaurant_id uuid,
  p_restaurant jsonb,
  p_rating numeric default null,
  p_want_to_go boolean default false,
  p_create_if_missing boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $save_restaurant_reliably$
declare
  actor_user_id uuid := (select auth.uid());
  actor_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  actor_name text := coalesce(nullif(p_restaurant ->> 'updated_by', ''), split_part(actor_email, '@', 1));
  next_section text := case
    when lower(replace(trim(coalesce(p_restaurant ->> 'journal_section', '')), '-', '_')) = 'order_in' then 'order_in'
    else 'dine_in'
  end;
  has_section boolean := p_restaurant ? 'journal_section';
  has_fast_food boolean := p_restaurant ? 'is_fast_food';
  has_order_channels boolean := p_restaurant ? 'order_channels';
  has_ordered_by boolean := p_restaurant ? 'ordered_by';
  saved_id uuid;
begin
  if actor_user_id is null or not public.is_approved_editor() then
    raise exception 'Only approved editors can save restaurants.';
  end if;
  if p_operation_id is null or p_restaurant_id is null then
    raise exception 'A stable save and restaurant ID are required.';
  end if;

  select receipt.entity_id into saved_id
  from private.save_operation_receipts as receipt
  where receipt.operation_id = p_operation_id
    and receipt.actor_id = actor_user_id
    and receipt.entity_type = 'restaurant';
  if found then return saved_id; end if;

  if nullif(trim(p_restaurant ->> 'name'), '') is null then
    raise exception 'Restaurant name is required.';
  end if;

  if p_create_if_missing then
    insert into public.restaurants (
      id, user_id, name, location, cuisine, playlist, playlists, price, maps,
      notes, visited, updated_at, updated_by, additional_locations,
      journal_section, is_fast_food, order_channels, ordered_by
    ) values (
      p_restaurant_id, actor_user_id, trim(p_restaurant ->> 'name'),
      coalesce(p_restaurant ->> 'location', ''), coalesce(p_restaurant ->> 'cuisine', ''),
      coalesce(p_restaurant ->> 'playlist', ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_restaurant -> 'playlists', '[]'::jsonb))), '{}'::text[]),
      coalesce(p_restaurant ->> 'price', '$$'), coalesce(p_restaurant ->> 'maps', ''),
      coalesce(p_restaurant ->> 'notes', ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_restaurant -> 'visited', '[]'::jsonb))), '{}'::text[]),
      now(), actor_name, coalesce(p_restaurant -> 'additional_locations', '[]'::jsonb),
      next_section,
      coalesce((p_restaurant ->> 'is_fast_food')::boolean, false),
      coalesce(p_restaurant -> 'order_channels', '[]'::jsonb),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_restaurant -> 'ordered_by', '[]'::jsonb))), '{}'::text[])
    );
  else
    update public.restaurants set
      name = trim(p_restaurant ->> 'name'),
      location = coalesce(p_restaurant ->> 'location', ''),
      cuisine = coalesce(p_restaurant ->> 'cuisine', ''),
      playlist = coalesce(p_restaurant ->> 'playlist', ''),
      playlists = coalesce(array(select jsonb_array_elements_text(coalesce(p_restaurant -> 'playlists', '[]'::jsonb))), '{}'::text[]),
      price = coalesce(p_restaurant ->> 'price', '$$'),
      maps = coalesce(p_restaurant ->> 'maps', ''), notes = coalesce(p_restaurant ->> 'notes', ''),
      visited = coalesce(array(select jsonb_array_elements_text(coalesce(p_restaurant -> 'visited', '[]'::jsonb))), '{}'::text[]),
      additional_locations = coalesce(p_restaurant -> 'additional_locations', additional_locations),
      journal_section = case when has_section then next_section else journal_section end,
      is_fast_food = case when has_fast_food then coalesce((p_restaurant ->> 'is_fast_food')::boolean, false) else is_fast_food end,
      order_channels = case when has_order_channels then coalesce(p_restaurant -> 'order_channels', '[]'::jsonb) else order_channels end,
      ordered_by = case when has_ordered_by then coalesce(array(select jsonb_array_elements_text(coalesce(p_restaurant -> 'ordered_by', '[]'::jsonb))), '{}'::text[]) else ordered_by end,
      updated_at = now(), updated_by = actor_name
    where id = p_restaurant_id and deleted_at is null;
    if not found then raise exception 'Restaurant is unavailable or in Trash.'; end if;
  end if;

  if p_rating is null then
    update public.restaurant_ratings set deleted_at = now(), deleted_by = actor_email
    where restaurant_id = p_restaurant_id and lower(rater_email) = actor_email and deleted_at is null;
  else
    if p_rating < 0.5 or p_rating > 5 then raise exception 'Rating must be between 0.5 and 5.'; end if;
    insert into public.restaurant_ratings (restaurant_id, rater_email, rater_name, rating, deleted_at, deleted_by)
    values (p_restaurant_id, actor_email, actor_name, p_rating, null, null)
    on conflict (restaurant_id, rater_email) do update set
      rater_name = excluded.rater_name, rating = excluded.rating, deleted_at = null, deleted_by = null;
  end if;

  if p_want_to_go then
    insert into public.restaurant_want_to_go (restaurant_id, user_email, updated_at)
    values (p_restaurant_id, actor_email, now())
    on conflict (restaurant_id, user_email) do update set updated_at = excluded.updated_at;
  end if;

  insert into private.save_operation_receipts (operation_id, actor_id, actor_email, entity_type, entity_id)
  values (p_operation_id, actor_user_id, actor_email, 'restaurant', p_restaurant_id);
  return p_restaurant_id;
end;
$save_restaurant_reliably$;

revoke all on function public.save_restaurant_reliably(uuid, uuid, jsonb, numeric, boolean, boolean) from public, anon, authenticated;
grant execute on function public.save_restaurant_reliably(uuid, uuid, jsonb, numeric, boolean, boolean) to authenticated;

create or replace function public.import_foodlog_batch(p_batch_id uuid, p_payload jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $import_batch$
declare
  restaurant_json jsonb;
  dish_json jsonb;
  photo_json jsonb;
  restaurant_id uuid;
  dish_id uuid;
  inserted_photo_id uuid;
  selected_photo_id uuid;
  imported_count integer := 0;
  actor_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  actor_name text := split_part(actor_email, '@', 1);
  rating_json jsonb;
  dish_verdict text;
  entry_section text;
begin
  if not public.is_approved_editor() then
    raise exception 'Only approved editors can import.';
  end if;
  if jsonb_typeof(p_payload) <> 'array' then
    raise exception 'Import payload must be an array.';
  end if;
  if exists (select 1 from public.restaurants where import_batch_id = p_batch_id) then
    return 0;
  end if;

  for restaurant_json in select value from jsonb_array_elements(p_payload)
  loop
    selected_photo_id := null;
    entry_section := case
      when lower(replace(trim(coalesce(restaurant_json ->> 'journalSection', restaurant_json ->> 'journal_section', '')), '-', '_')) = 'order_in'
        then 'order_in'
      else 'dine_in'
    end;

    insert into public.restaurants (
      name, location, cuisine, playlist, playlists, price, maps, notes, visited,
      updated_at, updated_by, import_batch_id, additional_locations,
      journal_section, is_fast_food, order_channels, ordered_by
    )
    values (
      trim(restaurant_json ->> 'name'),
      trim(coalesce(restaurant_json ->> 'location', '')),
      trim(coalesce(restaurant_json ->> 'cuisine', '')),
      coalesce(restaurant_json -> 'playlists' ->> 0, ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(restaurant_json -> 'playlists', '[]'::jsonb))), '{}'::text[]),
      coalesce(restaurant_json ->> 'price', '$$'),
      coalesce(restaurant_json ->> 'maps', ''),
      coalesce(restaurant_json ->> 'notes', ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(restaurant_json -> 'visited', '[]'::jsonb))), '{}'::text[]),
      now(), actor_name, p_batch_id, coalesce(restaurant_json -> 'additionalLocations', '[]'::jsonb),
      entry_section,
      coalesce((coalesce(restaurant_json ->> 'isFastFood', restaurant_json ->> 'is_fast_food'))::boolean, false),
      coalesce(restaurant_json -> 'orderChannels', restaurant_json -> 'order_channels', '[]'::jsonb),
      coalesce(array(select jsonb_array_elements_text(coalesce(restaurant_json -> 'orderedBy', restaurant_json -> 'ordered_by', '[]'::jsonb))), '{}'::text[])
    )
    returning id into restaurant_id;

    for photo_json in
      select value from jsonb_array_elements(coalesce(restaurant_json -> 'photos', '[]'::jsonb))
    loop
      if nullif(photo_json ->> 'photoPath', '') is not null then
        insert into public.restaurant_photos (restaurant_id, photo_path)
        values (restaurant_id, photo_json ->> 'photoPath')
        returning id into inserted_photo_id;
        if photo_json -> 'isCover' = 'true'::jsonb then
          selected_photo_id := inserted_photo_id;
        end if;
      end if;
    end loop;

    if selected_photo_id is not null then
      update public.restaurants set cover_photo_id = selected_photo_id where id = restaurant_id;
    end if;

    for dish_json in
      select value from jsonb_array_elements(coalesce(restaurant_json -> 'dishes', '[]'::jsonb))
    loop
      dish_verdict := lower(trim(coalesce(dish_json ->> 'verdict', '')));
      if dish_verdict not in ('', 'must_order', 'solid', 'skip') then
        dish_verdict := '';
      end if;

      insert into public.dishes (
        restaurant_id, name, verdict, rating, liked_by, notes, photo_path, updated_at, updated_by
      )
      values (
        restaurant_id,
        trim(dish_json ->> 'name'),
        dish_verdict,
        0,
        coalesce(array(select jsonb_array_elements_text(coalesce(dish_json -> 'likedBy', '[]'::jsonb))), '{}'::text[]),
        '',
        coalesce(dish_json ->> 'photoPath', ''),
        now(), actor_name
      )
      returning id into dish_id;

      for photo_json in
        select value from jsonb_array_elements(coalesce(dish_json -> 'photos', '[]'::jsonb))
      loop
        if nullif(photo_json ->> 'photoPath', '') is not null then
          insert into public.dish_photos (dish_id, photo_path)
          values (dish_id, photo_json ->> 'photoPath') returning id into inserted_photo_id;
          if photo_json -> 'isCover' = 'true'::jsonb then
            update public.dishes set cover_photo_id = inserted_photo_id where id = dish_id;
          end if;
        end if;
      end loop;

      rating_json := coalesce(dish_json -> 'ratings' -> 0, null);
      if rating_json is not null and coalesce((rating_json ->> 'rating')::numeric, 0) >= 0.5 then
        insert into public.dish_ratings (dish_id, rater_email, rater_name, rating, notes)
        values (
          dish_id, actor_email, actor_name, (rating_json ->> 'rating')::numeric,
          coalesce(rating_json ->> 'notes', '')
        );
      end if;
    end loop;

    rating_json := coalesce(restaurant_json -> 'ratings' -> 0, null);
    if rating_json is not null and coalesce((rating_json ->> 'rating')::numeric, 0) >= 0.5 then
      insert into public.restaurant_ratings (restaurant_id, rater_email, rater_name, rating, notes)
      values (
        restaurant_id, actor_email, actor_name, (rating_json ->> 'rating')::numeric,
        coalesce(rating_json ->> 'notes', '')
      );
    end if;

    imported_count := imported_count + 1;
  end loop;
  return imported_count;
end;
$import_batch$;

revoke all on function public.import_foodlog_batch(uuid, jsonb) from public;
grant execute on function public.import_foodlog_batch(uuid, jsonb) to authenticated;

-- Allow any approved editor (not only the restaurant creator) to record an order
-- on an active Order in place without broadening general restaurants UPDATE RLS.
create or replace function public.record_restaurant_order(
  p_restaurant_id uuid,
  p_actor_name text default ''
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  display_name text := left(trim(coalesce(nullif(trim(p_actor_name), ''), split_part(actor_email, '@', 1), 'Ordered')), 80);
  current_ordered text[];
  next_ordered text[];
begin
  if (select auth.uid()) is null or not public.is_approved_editor() then
    raise exception 'Only approved editors can record orders.';
  end if;
  if p_restaurant_id is null then
    raise exception 'Restaurant ID is required.';
  end if;

  select ordered_by into current_ordered
  from public.restaurants
  where id = p_restaurant_id
    and deleted_at is null
    and journal_section = 'order_in'
  for update;

  if not found then
    raise exception 'Order in place is unavailable or in Trash.';
  end if;

  if exists (
    select 1
    from unnest(coalesce(current_ordered, '{}'::text[])) as entry
    where lower(trim(entry)) = lower(display_name)
  ) then
    return coalesce(current_ordered, '{}'::text[]);
  end if;

  next_ordered := array_append(coalesce(current_ordered, '{}'::text[]), display_name);
  update public.restaurants
    set ordered_by = next_ordered,
        updated_at = now()
  where id = p_restaurant_id;

  return next_ordered;
end;
$$;

revoke all on function public.record_restaurant_order(uuid, text) from public, anon, authenticated;
grant execute on function public.record_restaurant_order(uuid, text) to authenticated;
