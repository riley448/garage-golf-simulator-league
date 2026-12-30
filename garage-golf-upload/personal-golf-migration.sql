-- Additive private outdoor rounds. No existing league, scoring, trip or journal data changes.
create table public.golf_personal_rounds(
 id uuid primary key default gen_random_uuid(),
 player_id integer not null references public.players(id),
 course text not null check(char_length(trim(course)) between 1 and 120),
 tee text not null default '' check(char_length(tee)<=70),
 play_date date not null,
 holes integer not null check(holes in (9,18)),
 start_hole integer not null check(start_hole=1 or (start_hole=10 and holes=9)),
 pars integer[] not null check(cardinality(pars)=holes and array_position(pars,null) is null and pars <@ array[3,4,5,6]),
 si integer[] not null check(cardinality(si)=holes and array_position(si,null) is null and si <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18]),
 yards integer[] not null check(cardinality(yards)=holes and array_position(yards,null) is null and 0<=all(yards) and 1000>=all(yards)),
 rating numeric(4,1) check(rating between 20 and 90),
 slope integer check(slope between 55 and 155),
 status text not null default 'active' check(status in ('active','complete','archived')),
 osm_ref jsonb check(osm_ref is null or (jsonb_typeof(osm_ref)='object' and pg_column_size(osm_ref)<2048)),
 map_snapshot jsonb check(map_snapshot is null or (jsonb_typeof(map_snapshot)='object' and pg_column_size(map_snapshot)<1500000)),
 notes text not null default '' check(char_length(notes)<=1500),
 created_at timestamptz not null default now()
);
create table public.golf_personal_holes(
 round_id uuid not null references public.golf_personal_rounds(id),
 hole integer not null check(hole between 1 and 18),
 strokes integer check(strokes between 1 and 30),
 putts integer check(putts between 0 and 30 and (strokes is null or putts<=strokes)),
 gir boolean,
 fairway_result text check(fairway_result in ('hit','left','right','short','other')),
 approach_miss text check(approach_miss in ('left','right','short','long','other')),
 penalties integer check(penalties between 0 and 30 and (strokes is null or penalties<=strokes)),
 up_down boolean,
 sand_save boolean,
 shots jsonb not null default '[]'::jsonb check(jsonb_typeof(shots)='array' and jsonb_array_length(shots)<=40 and pg_column_size(shots)<50000),
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now(),
 primary key(round_id,hole)
);
create index personal_round_owner_date on public.golf_personal_rounds(player_id,play_date desc,created_at desc);
alter table public.golf_personal_rounds enable row level security;
alter table public.golf_personal_holes enable row level security;
revoke all on public.golf_personal_rounds,public.golf_personal_holes from anon,authenticated;
grant select,insert on public.golf_personal_rounds to authenticated;
grant update(status,osm_ref,map_snapshot,notes) on public.golf_personal_rounds to authenticated;
grant select,insert on public.golf_personal_holes to authenticated;
grant update(strokes,putts,gir,fairway_result,approach_miss,penalties,up_down,sand_save,shots) on public.golf_personal_holes to authenticated;
create policy personal_round_read on public.golf_personal_rounds for select to authenticated using(player_id=(select private.current_player()));
create policy personal_round_create on public.golf_personal_rounds for insert to authenticated with check(player_id=(select private.current_player()) and status='active');
create policy personal_round_edit on public.golf_personal_rounds for update to authenticated using(player_id=(select private.current_player())) with check(player_id=(select private.current_player()));
create policy personal_hole_read on public.golf_personal_holes for select to authenticated using(exists(select 1 from public.golf_personal_rounds r where r.id=round_id and r.player_id=(select private.current_player())));
create policy personal_hole_create on public.golf_personal_holes for insert to authenticated with check(exists(select 1 from public.golf_personal_rounds r where r.id=round_id and r.player_id=(select private.current_player()) and r.status='active'));
create policy personal_hole_edit on public.golf_personal_holes for update to authenticated using(exists(select 1 from public.golf_personal_rounds r where r.id=round_id and r.player_id=(select private.current_player()) and r.status='active')) with check(exists(select 1 from public.golf_personal_rounds r where r.id=round_id and r.player_id=(select private.current_player()) and r.status='active'));
-- Validate shot points and playing-hole range; no privileged access.
create function private.validate_personal_hole() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_personal_rounds%rowtype; p jsonb; s jsonb; k text; idx int;
begin
 select * into r from public.golf_personal_rounds where id=new.round_id for share;
 if not found or r.status<>'active' or new.hole<r.start_hole or new.hole>=r.start_hole+r.holes then raise exception 'Hole is not on an open personal round'; end if;
 idx:=new.hole-r.start_hole+1;
 if r.pars[idx]=3 and new.fairway_result is not null then raise exception 'Fairway tracking does not apply on par 3';end if;
 if new.gir=true and new.approach_miss is not null then raise exception 'A GIR cannot also be a missed green';end if;
 if new.strokes is null and (new.putts is not null or new.gir is not null or new.fairway_result is not null or new.approach_miss is not null or new.penalties is not null or new.up_down is not null or new.sand_save is not null) then raise exception 'Enter strokes before hole statistics';end if;
 if new.putts is not null and new.penalties is not null and new.putts+new.penalties>new.strokes then raise exception 'Putts and penalties cannot exceed strokes';end if;
 for s in select value from jsonb_array_elements(new.shots) loop
  if jsonb_typeof(s) is distinct from 'object' or jsonb_typeof(s->'club') is distinct from 'string' or char_length(s->>'club') not between 1 and 30 or jsonb_typeof(s->'start') is distinct from 'object' then raise exception 'Invalid shot';end if;
  foreach k in array array['start','end'] loop
   p:=s->k;
   if k='end' and (p is null or p='null'::jsonb) then continue;end if;
   if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'lat') is distinct from 'number' or jsonb_typeof(p->'lon') is distinct from 'number' or (p->>'lat')::numeric not between -90 and 90 or (p->>'lon')::numeric not between -180 and 180 then raise exception 'Invalid shot coordinates';end if;
  end loop;
 end loop;
 if tg_op='UPDATE' then new.revision:=old.revision+1;else new.revision:=1;end if;
 new.updated_at:=now();
 return new;
end$$;
create trigger personal_hole_validate before insert or update on public.golf_personal_holes for each row execute function private.validate_personal_hole();
create function private.validate_personal_round() returns trigger language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 if new.status='complete' and old.status is distinct from 'complete' then
  select count(*) into n from public.golf_personal_holes where round_id=new.id and strokes is not null;
  if n<>new.holes then raise exception 'Save all hole scores before completing a round';end if;
 end if;
 return new;
end$$;
create trigger personal_round_validate before update of status on public.golf_personal_rounds for each row execute function private.validate_personal_round();
