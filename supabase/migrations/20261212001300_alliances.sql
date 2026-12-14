create table game_private.alliances (
 id uuid primary key default gen_random_uuid(),
 name text not null check(name ~ '^[A-Za-z0-9_ ][A-Za-z0-9_ ]{2,23}$'),
 code_hash text not null
);
create unique index alliance_names on game_private.alliances(lower(name));
create table game_private.members (
 player uuid primary key references auth.users on delete cascade,
 team uuid not null references game_private.alliances on delete cascade,
 slot smallint not null check(slot between 1 and 4),
 unique(team,slot)
);
create table game_private.invites (
 recipient uuid references auth.users on delete cascade,
 team uuid references game_private.alliances on delete cascade,
 primary key(recipient,team)
);
create index invites_team on game_private.invites(team);
alter table game_private.alliances enable row level security;
alter table game_private.members enable row level security;
alter table game_private.invites enable row level security;
revoke all on game_private.alliances,game_private.members,game_private.invites from public,anon,authenticated;

create function game_private.clean_team() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from game_private.alliances where id=old.team for update;
 delete from game_private.alliances where id=old.team and not exists
   (select from game_private.members where team=old.team);
 return old;
end $$;
create trigger clean_team after delete on game_private.members for each row execute function game_private.clean_team();

create function game_private.team_action(op text,label text,code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); current_team uuid; target uuid; a game_private.alliances; free_slot int;
begin
 perform 1 from auth.users where id=me for update;
 if not found then raise exception 'Login required'; end if;
 select team into current_team from game_private.members where player=me;
 label:=trim(label);
 if op='leave' then
   delete from game_private.members where player=me;
 elsif op='dismiss' then
   delete from game_private.invites where recipient=me and team in
     (select id from game_private.alliances where name=label);
 elsif op='invite' then
   if current_team is null then raise exception 'Join an alliance first'; end if;
   select id into target from auth.users where email=lower(label)||'@players.example.invalid' and id<>me and deleted_at is null;
   if target is null then raise exception 'Player not found'; end if;
   if exists(select from game_private.members where player=target and team=current_team) then raise exception 'Already a teammate'; end if;
   if (select count(*) from game_private.members where team=current_team)>=4 then raise exception 'Alliance full'; end if;
   insert into game_private.invites values(target,current_team) on conflict do nothing;
 elsif op in ('join','create') then
   if current_team is not null then raise exception 'Leave your current alliance first'; end if;
   if label is null or label !~ '^[A-Za-z0-9_ ]{3,24}$' then raise exception 'Use 3–24 letters, numbers, spaces or underscores'; end if;
   if code is null or length(code)<6 or octet_length(code)>72 then raise exception 'Use a passcode of 6–72 bytes'; end if;
   if op='create' then
     insert into game_private.alliances(name,code_hash) values(label,extensions.crypt(code,extensions.gen_salt('bf',10)))
       on conflict do nothing returning * into a;
     if not found then raise exception 'Alliance name taken'; end if;
   else
     select * into a from game_private.alliances where lower(name)=lower(label) for update;
     if a.id is null or extensions.crypt(code,a.code_hash) is distinct from a.code_hash then raise exception 'Incorrect alliance name or passcode'; end if;
   end if;
   select min(i) into free_slot from generate_series(1,4) i where not exists
     (select from game_private.members where team=a.id and slot=i);
   if free_slot is null then raise exception 'Alliance full'; end if;
   insert into game_private.members values(me,a.id,free_slot);
   delete from game_private.invites where recipient=me and team=a.id;
 else raise exception 'Unknown action';
 end if;
 return 'true'::jsonb;
end $$;

create function public.team_action(op text,label text,code text) returns jsonb
language sql security invoker set search_path='' as $$
 select game_private.team_action(op,label,code);
$$;
revoke all on function public.team_action(text,text,text),game_private.team_action(text,text,text) from public,anon;
grant execute on function public.team_action(text,text,text),game_private.team_action(text,text,text) to authenticated;

create or replace function game_private.territory_view(l integer,t integer,r integer,b integer)
returns jsonb language sql stable security definer set search_path='' as $$
 with owners as (
  select u.id, split_part(u.email,'@',1) as handle,a.name as team,
    coalesce('['||a.name||']',split_part(u.email,'@',1)) as label
  from auth.users u left join game_private.members m on m.player=u.id
  left join game_private.alliances a on a.id=m.team
  where u.email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$' and u.deleted_at is null
 ), self as (select * from owners where id=auth.uid()),
 scores as (select label as name,count(*) as total from game_private.territory join owners on owner_id=id group by label),
 leaders as (select * from scores order by total desc,name limit 10)
 select jsonb_build_object(
  'team',(select team from self),
  'members',coalesce((select jsonb_agg(handle order by handle) from owners where team=(select team from self)),'[]'),
  'invites',coalesce((select jsonb_agg(name order by name) from game_private.invites join game_private.alliances on team=id where recipient=auth.uid()),'[]'),
  'tiles',coalesce((select jsonb_agg(jsonb_build_array(x,y,label) order by x,y)
    from game_private.territory join owners on id=owner_id
    where x between l and least(r,l+199) and y between t and least(b,t+199)), '[]'),
  'mine',coalesce((select total from scores where name=(select label from self)),0),
  'leaders',coalesce((select jsonb_agg(leaders order by total desc,name) from leaders),'[]'));
$$;
