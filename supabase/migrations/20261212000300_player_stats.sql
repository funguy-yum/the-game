create table game_private.player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  health smallint not null default 3 check (health between 0 and 3)
);
alter table game_private.player_stats enable row level security;
revoke all on game_private.player_stats from public, anon, authenticated;

-- Players without a stats row start at full health.
create or replace function game_private.other_players() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', split_part(u.email, '@', 1),
    'health', coalesce(s.health, 3),
    'x', coalesce(p.x, 500), 'y', coalesce(p.y, 500)
  ) order by u.email), '[]'::jsonb)
  from auth.users u left join public.player_positions p on p.user_id = u.id
  left join game_private.player_stats s on s.user_id = u.id
  where u.id <> auth.uid() and u.deleted_at is null
    and u.email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$';
$$;
