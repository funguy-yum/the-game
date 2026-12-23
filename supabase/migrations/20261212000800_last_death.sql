alter table public.player_positions add column last_death jsonb;

-- The owner-only position row is already included in player_snapshot.
create or replace function game_private.respawn() returns trigger language plpgsql
security invoker set search_path='' as $$
declare tile integer; killer text;
begin
  select split_part(email,'@',1) into killer from auth.users
    where id=auth.uid() and email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$';
  insert into public.player_positions(user_id,x,y,revision)
    values(new.user_id,500,500,0) on conflict do nothing;
  select (y*1000+x+1+floor(random()*999999)::integer)%1000000 into tile
    from public.player_positions where user_id=new.user_id for update;
  -- All expressions read the original row, before randomizing the spawn.
  update public.player_positions set
    last_death=jsonb_build_object('killer',killer,'x',x,'y',y),
    x=tile%1000,y=tile/1000,revision=0,life=life+1
    where user_id=new.user_id;
  new.health:=3;
  return new;
end;
$$;
