create table public.player_positions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  x integer not null check (x between 0 and 999),
  y integer not null check (y between 0 and 999),
  revision bigint not null
);
alter table public.player_positions enable row level security;
revoke all on public.player_positions from anon, authenticated, public;
grant select, insert, update on public.player_positions to authenticated;
create policy own_position on public.player_positions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A delayed autosave must never overwrite a newer close or logout save.
create function public.save_position(px integer, py integer, seq bigint)
returns void language sql security invoker set search_path = '' as $$
  insert into public.player_positions as p (user_id,x,y,revision)
  values (auth.uid(),px,py,seq)
  on conflict (user_id) do update set x=excluded.x,y=excluded.y,revision=excluded.revision
  where p.revision < excluded.revision;
$$;
revoke execute on function public.save_position(integer,integer,bigint) from public, anon;
grant execute on function public.save_position(integer,integer,bigint) to authenticated;
