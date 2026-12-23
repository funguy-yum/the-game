create schema if not exists game_private;
grant usage on schema game_private to authenticated;

-- Only expose game handles and tiles. Keep raw Auth rows and save revisions private.
create function game_private.other_players() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', split_part(u.email, '@', 1),
    'x', coalesce(p.x, 500), 'y', coalesce(p.y, 500)
  ) order by u.email), '[]'::jsonb)
  from auth.users u left join public.player_positions p on p.user_id = u.id
  where u.id <> auth.uid() and u.deleted_at is null
    and u.email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$';
$$;
revoke all on function game_private.other_players() from public, anon;
grant execute on function game_private.other_players() to authenticated;

create function public.other_players() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select game_private.other_players();
$$;
revoke all on function public.other_players() from public, anon;
grant execute on function public.other_players() to authenticated;
