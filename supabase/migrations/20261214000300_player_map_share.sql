create or replace function game_private.territory_view(l integer,t integer,r integer,b integer)
returns jsonb language sql stable security definer set search_path='' as $$
 with owners as (
  select u.id, split_part(u.email,'@',1) as handle,a.name as team,
    coalesce('['||a.name||']',split_part(u.email,'@',1)) as label
  from auth.users u left join game_private.members m on m.player=u.id
  left join game_private.alliances a on a.id=m.team
  where u.email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$' and u.deleted_at is null
 ), self as (select * from owners where id=auth.uid()),
 individual as (
   select handle,label,count(*) as total
   from game_private.territory join owners on owner_id=id
   group by handle,label
 ),
 scores as (select label as name,sum(total) as total from individual group by label),
 leaders as (select * from scores order by total desc,name limit 10)
 select jsonb_build_object(
  'individual',coalesce((select jsonb_object_agg(handle,total) from individual),'{}'),
  'team',(select team from self),
  'members',coalesce((select jsonb_agg(handle order by handle) from owners where team=(select team from self)),'[]'),
  'invites',coalesce((select jsonb_agg(name order by name) from game_private.invites join game_private.alliances on team=id where recipient=auth.uid()),'[]'),
  'tiles',coalesce((select jsonb_agg(jsonb_build_array(x,y,label) order by x,y)
    from game_private.territory join owners on id=owner_id
    where x between l and least(r,l+199) and y between t and least(b,t+199)), '[]'),
  'mine',coalesce((select total from scores where name=(select label from self)),0),
  'leaders',coalesce((select jsonb_agg(leaders order by total desc,name) from leaders),'[]'));
$$;
