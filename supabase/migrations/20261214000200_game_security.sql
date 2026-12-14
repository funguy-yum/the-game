-- Keep movement limits private even though players can read their position.
create table game_private.action_limits (
  player uuid primary key references auth.users(id) on delete cascade,
  movement_until timestamptz,
  team_until timestamptz
);
alter table game_private.action_limits enable row level security;
revoke all on game_private.action_limits from public, anon, authenticated;
revoke create on schema public, game_private from public, anon, authenticated;

-- Older clients send only a destination. Apply the same distance and time
-- budget to both save signatures, including the first move after spawn.
create or replace function game_private.save_position(px integer, py integer, seq bigint, expected_life integer)
returns void language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  previous public.player_positions%rowtype;
  moves bigint;
  deadline timestamptz;
begin
  insert into public.player_positions(user_id,x,y,revision)
    values(me,500,500,0) on conflict do nothing;
  select * into previous from public.player_positions where user_id=me for update;
  if previous.life is distinct from expected_life or seq <= previous.revision then return; end if;
  if px is null or py is null or px not between 0 and 999 or py not between 0 and 999
     or seq is null or seq > 9007199254740991 then
    raise sqlstate 'PT409' using message='Invalid position';
  end if;
  moves := seq - previous.revision;
  if moves > 66 or greatest(abs(px-previous.x),abs(py-previous.y)) > moves then
    raise sqlstate 'PT409' using message='Invalid movement';
  end if;

  -- Accommodate keyboard repeat, delayed batches and short bursts.
  insert into game_private.action_limits(player) values(me) on conflict do nothing;
  select greatest(movement_until, now() - interval '1 second') + moves * interval '15 milliseconds'
    into deadline from game_private.action_limits where player=me for update;
  if deadline > now() then
    raise sqlstate 'PT429' using message='Movement too fast';
  end if;
  update game_private.action_limits set movement_until=deadline where player=me;
  update public.player_positions set x=px,y=py,revision=seq where user_id=me;
end;
$$;

create or replace function game_private.save_steps(px integer, py integer, seq bigint, expected_life integer, steps integer[])
returns void language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  previous public.player_positions%rowtype;
  remaining integer;
  path integer[];
  square_id integer;
  visited integer[] := array[]::integer[];
  cx integer;
  cy integer;
begin
  insert into public.player_positions(user_id,x,y,revision)
    values(me,500,500,0) on conflict do nothing;
  select * into previous from public.player_positions where user_id = me for update;
  if previous.life is distinct from expected_life or seq <= previous.revision then return; end if;

  -- Overlapping autosaves can include a prefix already committed. Only credit
  -- a contiguous path from the locked position to the new destination.
  if seq is null or cardinality(steps) > 66 or steps is null or array_ndims(steps) is distinct from 1
     or seq - previous.revision > cardinality(steps) then
    raise sqlstate 'PT409' using message='Invalid movement path';
  end if;
  path := steps[array_upper(steps,1) - (seq - previous.revision)::integer + 1:array_upper(steps,1)];
  cx := previous.x;
  cy := previous.y;
  foreach square_id in array path loop
    if square_id is null or square_id not between 0 and 999999
       or abs(square_id % 1000 - cx) > 1 or abs(square_id / 1000 - cy) > 1 then
      raise sqlstate 'PT409' using message='Invalid movement path';
    end if;
    if square_id <> cy * 1000 + cx then visited := array_append(visited, square_id); end if;
    cx := square_id % 1000;
    cy := square_id / 1000;
  end loop;
  if cx <> px or cy <> py then
    raise sqlstate 'PT409' using message='Invalid movement path';
  end if;
  perform game_private.save_position(px, py, seq, expected_life);
  select 1000 - count(*) into remaining from game_private.explored where player = me;
  if remaining > 0 then
    insert into game_private.explored (player, square)
      select me, square from unnest(visited) as step(square)
      except select me, square from game_private.explored where player = me
      limit remaining
      on conflict do nothing;
  end if;
end;
$$;

-- Keep the existing membership transaction behind a per-player limiter.
alter function game_private.team_action(text,text,text) rename to perform_team_action;
revoke execute on function game_private.perform_team_action(text,text,text) from public,anon,authenticated;

create function game_private.team_action(op text,label text,code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  deadline timestamptz;
begin
  if op not in ('join','create','invite') then
    return game_private.perform_team_action(op,label,code);
  end if;
  perform 1 from auth.users where id=me for update;
  insert into game_private.action_limits(player) values(me) on conflict do nothing;
  select greatest(team_until,now()-interval '1 minute') + interval '10 seconds'
    into deadline from game_private.action_limits where player=me for update;
  if deadline > now() then
    raise sqlstate 'PT429' using message='Try again in a few seconds';
  end if;
  update game_private.action_limits set team_until=deadline where player=me;
  -- Preserve the attempt counter when a passcode is rejected.
  begin
    return game_private.perform_team_action(op,label,code);
  exception when raise_exception then
    perform set_config('response.status','400',true);
    return jsonb_build_object('code','P0001','message',sqlerrm);
  end;
end;
$$;
revoke all on function game_private.team_action(text,text,text) from public,anon;
grant execute on function game_private.team_action(text,text,text) to authenticated;
