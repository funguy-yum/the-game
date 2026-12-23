create table game_private.teleport_testers (user_id uuid primary key references auth.users(id) on delete cascade);
alter table game_private.teleport_testers enable row level security;
revoke all on game_private.teleport_testers from public,anon,authenticated;
insert into game_private.teleport_testers select id from auth.users where deleted_at is null and email in ('freshman@players.example.invalid','sophomore@players.example.invalid','asdf@players.example.invalid');

create function game_private.can_teleport() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from game_private.teleport_testers where user_id=auth.uid());
$$;

create function game_private.test_teleport(px integer,py integer,expected_life integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not game_private.can_teleport() then raise insufficient_privilege; end if;
  if px is null or py is null or px not between 0 and 999 or py not between 0 and 999 then raise invalid_parameter_value; end if;
  insert into public.player_positions(user_id,x,y,revision) values(auth.uid(),500,500,0) on conflict do nothing;
  update public.player_positions set x=px,y=py,revision=revision+1 where user_id=auth.uid() and life=expected_life
    returning jsonb_build_object('x',x,'y',y,'revision',revision) into result;
  if not found then raise sqlstate 'PT409' using message='Player respawned'; end if;
  return result;
end $$;

create function public.test_teleport(px integer,py integer,expected_life integer) returns jsonb language sql security invoker set search_path='' as $$
  select game_private.test_teleport(px,py,expected_life);
$$;
revoke all on function game_private.can_teleport(),game_private.test_teleport(integer,integer,integer),public.test_teleport(integer,integer,integer) from public,anon;
grant execute on function game_private.can_teleport(),game_private.test_teleport(integer,integer,integer),public.test_teleport(integer,integer,integer) to authenticated;

create or replace function public.player_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('health',game_private.my_health(),'attack_range',game_private.my_range(),
    'players',game_private.other_players(),'can_teleport',game_private.can_teleport(),
    'position',(select to_jsonb(p)-'user_id' from public.player_positions p where user_id=auth.uid()));
$$;

create or replace function game_private.other_players() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', split_part(u.email, '@', 1),
    'square_color', left(u.raw_user_meta_data->>'square_color', 16),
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
