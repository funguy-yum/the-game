create table game_private.losses(
 id bigint generated always as identity primary key,
 victim uuid not null references auth.users on delete cascade,
 taken_by text not null, x int not null, y int not null
);
create index losses_victim on game_private.losses(victim,id);
alter table game_private.losses enable row level security;
revoke all on game_private.losses from public,anon,authenticated;

create function game_private.take_tile(px int,py int,expected_life int,expected_owner text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); rival uuid; handle text;
begin
 select owner_id into rival from game_private.territory where x=px and y=py for update;
 if rival is null or rival=me then return false; end if;
 perform id from auth.users where id in (me,rival) order by id for share;
 select split_part(email,'@',1) into handle from auth.users where id=me
   and email ~ '^[a-z0-9_]{3,24}@players[.]example[.]invalid$';
 if handle is null or not exists(
   select from auth.users u left join game_private.members m on m.player=u.id
   left join game_private.alliances a on a.id=m.team
   where u.id=rival and coalesce('['||a.name||']',split_part(u.email,'@',1))=expected_owner
 ) or exists(select from game_private.members a join game_private.members b using(team)
   where a.player=me and b.player=rival) then return false; end if;
 insert into public.player_positions(user_id,x,y,revision) values(me,500,500,0) on conflict do nothing;
 perform 1 from public.player_positions where user_id=me and x=px and y=py and life=expected_life for update;
 if not found then return false; end if;
 update game_private.territory set owner_id=me where x=px and y=py;
 insert into game_private.losses(victim,taken_by,x,y) values(rival,handle,px,py);
 return true;
end $$;
create function public.take_tile(px int,py int,expected_life int,expected_owner text)
returns boolean language sql security invoker set search_path='' as $$
 select game_private.take_tile(px,py,expected_life,expected_owner);
$$;

create function game_private.loss_report(ack bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if ack is not null then
   delete from game_private.losses where victim=auth.uid() and id<=ack;
   return '[]'::jsonb;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',taken_by,'x',x,'y',y) order by id),'[]')
 from game_private.losses where victim=auth.uid());
end $$;
create function public.loss_report(ack bigint) returns jsonb
language sql security invoker set search_path='' as $$
 select game_private.loss_report(ack);
$$;
revoke all on function game_private.loss_report(bigint),public.loss_report(bigint),game_private.take_tile(int,int,int,text),public.take_tile(int,int,int,text) from public,anon;
grant execute on function game_private.loss_report(bigint),public.loss_report(bigint),game_private.take_tile(int,int,int,text),public.take_tile(int,int,int,text) to authenticated;
