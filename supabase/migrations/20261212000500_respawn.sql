alter table public.player_positions add column life integer not null default 0;
revoke insert, update on public.player_positions from authenticated;

-- A lethal hit and its respawn commit together, including for offline players.
create function game_private.respawn() returns trigger language plpgsql
security invoker set search_path = '' as $$
declare tile integer;
begin
  insert into public.player_positions(user_id,x,y,revision)
    values(new.user_id,500,500,0) on conflict do nothing;
  select (y*1000+x+1+floor(random()*999999)::integer)%1000000 into tile
    from public.player_positions where user_id=new.user_id for update;
  update public.player_positions set x=tile%1000,y=tile/1000,revision=0,life=life+1
    where user_id=new.user_id;
  new.health:=3;
  return new;
end;
$$;
create trigger on_death before update of health on game_private.player_stats
for each row when (new.health=0) execute function game_private.respawn();
update game_private.player_stats set health=0 where health=0;

drop function public.save_position(integer,integer,bigint);
create function game_private.save_position(px integer,py integer,seq bigint,expected_life integer)
returns void language sql security definer set search_path = '' as $$
  insert into public.player_positions as p (user_id,x,y,revision)
  values(auth.uid(),px,py,seq)
  on conflict(user_id) do update set x=excluded.x,y=excluded.y,revision=excluded.revision
  where p.life=expected_life and p.revision < excluded.revision;
$$;
create function public.save_position(px integer,py integer,seq bigint,expected_life integer)
returns void language sql security invoker set search_path = '' as $$
  select game_private.save_position(px,py,seq,expected_life);
$$;
revoke all on function game_private.save_position(integer,integer,bigint,integer),
 public.save_position(integer,integer,bigint,integer) from public,anon;
grant execute on function game_private.save_position(integer,integer,bigint,integer),
 public.save_position(integer,integer,bigint,integer) to authenticated;

create or replace function public.player_snapshot() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('health',game_private.my_health(),'players',game_private.other_players(),
    'position',(select to_jsonb(p)-'user_id' from public.player_positions p where user_id=auth.uid()));
$$;
