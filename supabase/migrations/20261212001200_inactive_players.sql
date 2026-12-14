create extension if not exists pg_cron;
create table game_private.player_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_active timestamptz not null default now()
);
alter table game_private.player_activity enable row level security;
revoke all on game_private.player_activity from public, anon, authenticated;

-- Start the clock at rollout for existing players.
insert into game_private.player_activity(user_id)
select id from auth.users where email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$';

create function game_private.record_activity() returns void language sql
security definer set search_path='' as $$
  insert into game_private.player_activity(user_id)
  select id from (select id from auth.users where id=auth.uid() for update) as locked_user
  on conflict(user_id) do update set last_active=greatest(player_activity.last_active,excluded.last_active);
$$;
create function public.record_activity() returns void language sql
security invoker set search_path='' as $$
  select game_private.record_activity();
$$;
revoke all on function game_private.record_activity(), public.record_activity() from public, anon;
grant execute on function game_private.record_activity(), public.record_activity() to authenticated;

create function game_private.prune_inactive_players() returns integer language plpgsql
security invoker set search_path='' as $$
declare removed integer;
begin
  -- Lock candidates and recheck activity before deletion. Never touch other Auth users.
  with expired as (
    select u.id from auth.users u
    left join game_private.player_activity a on a.user_id=u.id
    where u.email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$'
      and greatest(u.created_at,u.last_sign_in_at,a.last_active) <= now()-interval '168 hours'
    order by u.id limit 100 for update of u skip locked
  )
  delete from auth.users u using expired e where u.id=e.id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function game_private.prune_inactive_players() from public,anon,authenticated;
select cron.schedule('game-prune-inactive-players','*/15 * * * *','select game_private.prune_inactive_players()');
