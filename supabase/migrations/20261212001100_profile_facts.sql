create or replace function game_private.other_players() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', split_part(u.email, '@', 1),
    'grade', case when u.raw_user_meta_data->>'grade_level' in ('freshman','sophomore','junior','senior')
      then u.raw_user_meta_data->>'grade_level' end,
    'facts', jsonb_build_object(
      'artist', left(u.raw_user_meta_data->'game_facts'->>'artist', 48),
      'dessert', left(u.raw_user_meta_data->'game_facts'->>'dessert', 48),
      'color', left(u.raw_user_meta_data->'game_facts'->>'color', 48)
    ),
    'health', coalesce(s.health, 3),
    'x', coalesce(p.x, 500), 'y', coalesce(p.y, 500)
  ) order by u.email), '[]'::jsonb)
  from auth.users u left join public.player_positions p on p.user_id = u.id
  left join game_private.player_stats s on s.user_id = u.id
  where u.id <> auth.uid() and u.deleted_at is null
    and u.email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$';
$$;
