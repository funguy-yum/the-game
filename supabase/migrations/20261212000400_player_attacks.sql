create function game_private.attack_player(target_name text) returns integer
language plpgsql security definer set search_path = '' as $$
declare remaining integer;
begin
  insert into game_private.player_stats as stats (user_id, health)
  select id, 2 from auth.users
  where email = target_name || '@players.example.invalid'
    and target_name ~ '^[a-z0-9_]{3,24}$' and deleted_at is null
    and id <> auth.uid()
  on conflict (user_id) do update set health = greatest(0, stats.health - 1)
  returning health into remaining;
  if remaining is null then raise exception 'Invalid player'; end if;
  return remaining;
end;
$$;

create function public.attack_player(target_name text) returns integer
language sql security invoker set search_path = '' as $$
  select game_private.attack_player(target_name);
$$;

create function game_private.my_health() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select health from game_private.player_stats where user_id = auth.uid()), 3);
$$;

create function public.player_snapshot() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('health', game_private.my_health(), 'players', game_private.other_players());
$$;

revoke all on function game_private.attack_player(text), public.attack_player(text),
  game_private.my_health(), public.player_snapshot() from public, anon;
grant execute on function game_private.attack_player(text), public.attack_player(text),
  game_private.my_health(), public.player_snapshot() to authenticated;
