-- Additive dish verdict tag ('', 'must_order', 'solid', 'skip').
-- Existing dishes, ratings, likes, and photos remain untouched.
alter table public.dishes
  add column if not exists verdict text not null default '';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'dishes_verdict_check'
      and conrelid = 'public.dishes'::regclass
  ) then
    alter table public.dishes
      add constraint dishes_verdict_check
      check (verdict in ('', 'must_order', 'solid', 'skip'));
  end if;
end
$$;

create or replace function public.save_dish_reliably(
  p_operation_id uuid,
  p_restaurant_id uuid,
  p_dish_id uuid,
  p_dish jsonb,
  p_rating numeric default null,
  p_review_notes text default '',
  p_create_if_missing boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $save_dish_reliably$
declare
  actor_user_id uuid := (select auth.uid());
  actor_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  actor_name text := coalesce(nullif(p_dish ->> 'updated_by', ''), split_part(actor_email, '@', 1));
  next_verdict text := lower(trim(coalesce(p_dish ->> 'verdict', '')));
  has_verdict boolean := p_dish ? 'verdict';
  saved_id uuid;
begin
  if actor_user_id is null or not public.is_approved_editor() then
    raise exception 'Only approved editors can save dishes.';
  end if;
  if p_operation_id is null or p_restaurant_id is null or p_dish_id is null then
    raise exception 'Stable save, restaurant, and dish IDs are required.';
  end if;

  select receipt.entity_id into saved_id
  from private.save_operation_receipts as receipt
  where receipt.operation_id = p_operation_id
    and receipt.actor_id = actor_user_id
    and receipt.entity_type = 'dish';
  if found then return saved_id; end if;

  if nullif(trim(p_dish ->> 'name'), '') is null then raise exception 'Dish name is required.'; end if;
  if next_verdict not in ('', 'must_order', 'solid', 'skip') then
    raise exception 'Invalid dish tag.';
  end if;

  if p_create_if_missing then
    insert into public.dishes (
      id, restaurant_id, user_id, name, verdict, rating, liked_by, notes, photo_path, updated_at, updated_by
    ) values (
      p_dish_id, p_restaurant_id, actor_user_id, trim(p_dish ->> 'name'), next_verdict, 0,
      coalesce(array(select jsonb_array_elements_text(coalesce(p_dish -> 'liked_by', '[]'::jsonb))), '{}'::text[]),
      '', coalesce(p_dish ->> 'photo_path', ''), now(), actor_name
    );
  else
    update public.dishes set
      name = trim(p_dish ->> 'name'),
      verdict = case when has_verdict then next_verdict else verdict end,
      liked_by = coalesce(array(select jsonb_array_elements_text(coalesce(p_dish -> 'liked_by', '[]'::jsonb))), '{}'::text[]),
      photo_path = coalesce(p_dish ->> 'photo_path', ''), updated_at = now(), updated_by = actor_name
    where id = p_dish_id and restaurant_id = p_restaurant_id and deleted_at is null;
    if not found then raise exception 'Dish is unavailable or in Trash.'; end if;
  end if;

  if p_rating is null then
    update public.dish_ratings set deleted_at = now(), deleted_by = actor_email
    where dish_id = p_dish_id and lower(rater_email) = actor_email and deleted_at is null;
  else
    if p_rating < 0.5 or p_rating > 5 then raise exception 'Rating must be between 0.5 and 5.'; end if;
    insert into public.dish_ratings (dish_id, rater_email, rater_name, rating, notes, deleted_at, deleted_by)
    values (p_dish_id, actor_email, actor_name, p_rating, coalesce(p_review_notes, ''), null, null)
    on conflict (dish_id, rater_email) do update set
      rater_name = excluded.rater_name, rating = excluded.rating, notes = excluded.notes,
      deleted_at = null, deleted_by = null;
  end if;

  insert into private.save_operation_receipts (operation_id, actor_id, actor_email, entity_type, entity_id)
  values (p_operation_id, actor_user_id, actor_email, 'dish', p_dish_id);
  return p_dish_id;
end;
$save_dish_reliably$;

revoke all on function public.save_dish_reliably(uuid, uuid, uuid, jsonb, numeric, text, boolean) from public, anon, authenticated;
grant execute on function public.save_dish_reliably(uuid, uuid, uuid, jsonb, numeric, text, boolean) to authenticated;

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

    insert into public.restaurants (
      name, location, cuisine, playlist, playlists, price, maps, notes, visited,
      updated_at, updated_by, import_batch_id, additional_locations
    )
    values (
      trim(restaurant_json ->> 'name'),
      trim(restaurant_json ->> 'location'),
      trim(restaurant_json ->> 'cuisine'),
      coalesce(restaurant_json -> 'playlists' ->> 0, ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(restaurant_json -> 'playlists', '[]'::jsonb))), '{}'::text[]),
      coalesce(restaurant_json ->> 'price', '$$'),
      coalesce(restaurant_json ->> 'maps', ''),
      coalesce(restaurant_json ->> 'notes', ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(restaurant_json -> 'visited', '[]'::jsonb))), '{}'::text[]),
      now(), actor_name, p_batch_id, coalesce(restaurant_json -> 'additionalLocations', '[]'::jsonb)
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
