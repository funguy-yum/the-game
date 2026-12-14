create table game_private.achievements (
  player uuid primary key references auth.users(id) on delete cascade,
  claimed integer not null default 0,
  taken integer not null default 0,
  defeated integer not null default 0
);

create table game_private.explored (
  player uuid references auth.users(id) on delete cascade,
  square integer check (square between 0 and 999999),
  primary key (player, square)
);
alter table game_private.achievements enable row level security;
alter table game_private.explored enable row level security;
revoke execute on function game_private.clean_team(), game_private.respawn() from public, anon, authenticated;
revoke all on game_private.achievements, game_private.explored from public, anon, authenticated;

create function game_private.record_achievement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then return null; end if;
  if tg_table_name = 'player_positions' then
    insert into game_private.achievements as a (player, defeated) values (auth.uid(), 1)
      on conflict (player) do update set defeated = least(5, a.defeated + 1);
  elsif tg_op = 'INSERT' then
    insert into game_private.achievements as a (player, claimed) values (new.owner_id, 1)
      on conflict (player) do update set claimed = least(100, a.claimed + 1);
  else
    insert into game_private.achievements as a (player, taken) values (new.owner_id, 1)
      on conflict (player) do update set taken = least(50, a.taken + 1);
  end if;
  return null;
end;
$$;

create trigger achievement_claim after insert on game_private.territory
for each row execute function game_private.record_achievement();
create trigger achievement_take after update of owner_id on game_private.territory
for each row when (old.owner_id <> new.owner_id) execute function game_private.record_achievement();
create trigger achievement_defeat after update of life on public.player_positions
for each row when (new.life > old.life) execute function game_private.record_achievement();

-- Keep the four-argument save available to older clients.
create function game_private.save_steps(px integer, py integer, seq bigint, expected_life integer, steps integer[])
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
  perform game_private.save_position(px, py, seq, expected_life);

  -- Overlapping autosaves can include a prefix already committed. Only credit
  -- a contiguous path from the locked position to the new destination.
  if steps is null or array_ndims(steps) is distinct from 1
     or seq - previous.revision > least(cardinality(steps), 1000) then return; end if;
  path := steps[array_upper(steps,1) - (seq - previous.revision)::integer + 1:array_upper(steps,1)];
  cx := previous.x;
  cy := previous.y;
  foreach square_id in array path loop
    if square_id is null or square_id not between 0 and 999999
       or abs(square_id % 1000 - cx) > 1 or abs(square_id / 1000 - cy) > 1 then return; end if;
    if square_id <> cy * 1000 + cx then visited := array_append(visited, square_id); end if;
    cx := square_id % 1000;
    cy := square_id / 1000;
  end loop;
  if cx <> px or cy <> py then return; end if;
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

create function public.save_position(px integer, py integer, seq bigint, expected_life integer, steps integer[])
returns void language sql security invoker set search_path='' as $$
  select game_private.save_steps(px, py, seq, expected_life, steps);
$$;

create function game_private.my_achievements() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('claimed', coalesce(a.claimed, 0), 'taken', coalesce(a.taken, 0),
    'defeated', coalesce(a.defeated, 0),
    'explored', (select count(*) from game_private.explored where player = auth.uid()))
  from (select auth.uid() as player) me left join game_private.achievements a using (player);
$$;

create function public.my_achievements() returns jsonb
language sql stable security invoker set search_path='' as $$
  select game_private.my_achievements();
$$;

revoke all on function game_private.record_achievement(), game_private.my_achievements(),
  public.my_achievements(), game_private.save_steps(integer,integer,bigint,integer,integer[]),
  public.save_position(integer,integer,bigint,integer,integer[]) from public, anon;
grant execute on function game_private.my_achievements(), public.my_achievements(),
  game_private.save_steps(integer,integer,bigint,integer,integer[]),
  public.save_position(integer,integer,bigint,integer,integer[]) to authenticated;
