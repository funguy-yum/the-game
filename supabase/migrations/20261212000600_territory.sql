create table game_private.territory (
  x integer check (x between 0 and 999),
  y integer check (y between 0 and 999),
  owner_id uuid not null references auth.users(id) on delete cascade,
  primary key (x,y)
);
create index territory_owner on game_private.territory(owner_id);
alter table game_private.territory enable row level security;
revoke all on game_private.territory from public, anon, authenticated;

create function game_private.claim_tile(px integer,py integer,expected_life integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare pos public.player_positions;
begin
  insert into public.player_positions(user_id,x,y,revision)
    values(auth.uid(),500,500,0) on conflict do nothing;
  select * into pos from public.player_positions where user_id=auth.uid() for update;
  if (pos.x,pos.y,pos.life) is distinct from (px,py,expected_life) then return false; end if;
  insert into game_private.territory values(px,py,auth.uid()) on conflict do nothing;
  return found;
end;
$$;

create function game_private.territory_view(l integer,t integer,r integer,b integer)
returns jsonb language sql stable security definer set search_path='' as $$
  with owners as (
    select id,split_part(email,'@',1) as name from auth.users
    where email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$' and deleted_at is null
  ), scores as (
    select owner_id,count(*) as total from game_private.territory group by owner_id
  ), leaders as (
    select name,total from scores join owners on id=owner_id order by total desc,name limit 10
  )
  select jsonb_build_object(
    'tiles',coalesce((select jsonb_agg(jsonb_build_array(x,y,name) order by x,y)
      from game_private.territory join owners on id=owner_id
      where x between l and least(r,l+199) and y between t and least(b,t+199)), '[]'),
    'mine',coalesce((select total from scores where owner_id=auth.uid()),0),
    'leaders',coalesce((select jsonb_agg(leaders order by total desc,name) from leaders),'[]'));
$$;

create function public.claim_tile(px integer,py integer,expected_life integer)
returns boolean language sql security invoker set search_path='' as $$
  select game_private.claim_tile(px,py,expected_life);
$$;
create function public.territory_view(l integer,t integer,r integer,b integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select game_private.territory_view(l,t,r,b);
$$;
revoke all on function public.claim_tile(integer,integer,integer),
 game_private.claim_tile(integer,integer,integer), public.territory_view(integer,integer,integer,integer),
 game_private.territory_view(integer,integer,integer,integer) from public,anon;
grant execute on function public.claim_tile(integer,integer,integer),
 game_private.claim_tile(integer,integer,integer), public.territory_view(integer,integer,integer,integer),
 game_private.territory_view(integer,integer,integer,integer) to authenticated;
