create or replace function game_private.attack_player(target_name text) returns integer
language plpgsql security definer set search_path='' as $$
declare victim uuid; remaining integer; distance integer;
begin
  select id into victim from auth.users
    where email=target_name || '@players.example.invalid'
    and target_name ~ '^[a-z0-9_]{3,24}$' and deleted_at is null and id<>auth.uid();
  if victim is null then raise exception 'Invalid player'; end if;

  -- Team changes lock the same user rows. Check membership after any pending changes.
  perform id from auth.users where id in (auth.uid(), victim) order by id for share;
  if exists (
    select 1 from game_private.members attacker
    join game_private.members defender using (team)
    where attacker.player=auth.uid() and defender.player=victim
  ) then return -2; end if;

  -- Serialize hits so a simultaneous respawn changes the next range check.
  insert into game_private.player_stats(user_id) values(victim) on conflict do nothing;
  perform 1 from game_private.player_stats where user_id=victim for update;
  select greatest(abs(coalesce(a.x,500)-coalesce(b.x,500)),
                  abs(coalesce(a.y,500)-coalesce(b.y,500))) into distance
  from (select 1) seed
  left join public.player_positions a on a.user_id=auth.uid()
  left join public.player_positions b on b.user_id=victim;
  if distance not between 1 and game_private.my_range() then return -1; end if;

  update game_private.player_stats set health=health-1 where user_id=victim returning health into remaining;
  return remaining;
end;
$$;
