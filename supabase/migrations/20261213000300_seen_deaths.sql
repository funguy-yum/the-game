alter table public.player_positions add column seen_life integer not null default 0;
-- The previous client always showed the last death. Start tracking new deaths here.
update public.player_positions set seen_life=life where life>0;

create function game_private.ack_death(shown_life integer) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update public.player_positions set seen_life=shown_life
    where user_id=auth.uid() and life=shown_life and seen_life<shown_life;
  return found;
end $$;
create function public.ack_death(shown_life integer) returns boolean
language sql security invoker set search_path='' as $$
  select game_private.ack_death(shown_life);
$$;
revoke all on function game_private.ack_death(integer), public.ack_death(integer) from public,anon;
grant execute on function game_private.ack_death(integer), public.ack_death(integer) to authenticated;
