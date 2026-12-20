-- Separate private trip records; no changes to simulator tables or policies.
create table public.golf_trip_roster (
 id integer primary key check (id=1),
 roster jsonb not null default '[]'::jsonb check (jsonb_typeof(roster)='array' and jsonb_array_length(roster)<=8)
);
create table public.golf_trip_rounds (
 id integer primary key check(id between 1 and 3),
 course text not null, tee text not null, rating numeric not null check(rating between 50 and 85),
 slope integer not null check(slope between 55 and 155), yards integer not null check(yards between 3000 and 8500),
 pars integer[] not null check(cardinality(pars)=18 and pars <@ array[3,4,5,6] and array_position(pars,null) is null),
 si integer[] not null check(cardinality(si)=18 and si @> array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18]),
 format text not null check(format in ('pairs','scramble','fours')),
 games text[] not null check(games <@ array['net','stableford','skins','team']),
 roster jsonb not null default '[]'::jsonb check(jsonb_typeof(roster)='array' and jsonb_array_length(roster) in (0,8)),
 teams jsonb not null default '[]'::jsonb check(jsonb_typeof(teams)='array'),
 finalized boolean not null default false
);
create table public.golf_trip_scores(
 round_id integer not null references public.golf_trip_rounds(id),
 slot integer not null check(slot between 1 and 12),
 hole integer not null check(hole between 1 and 18),
 strokes integer check(strokes between 1 and 30),
 updated_at timestamptz not null default now(),
 primary key(round_id,slot,hole)
);
alter table public.golf_trip_roster enable row level security;
alter table public.golf_trip_rounds enable row level security;
alter table public.golf_trip_scores enable row level security;
revoke all on public.golf_trip_roster,public.golf_trip_rounds,public.golf_trip_scores from anon,authenticated;
grant select,update on public.golf_trip_roster,public.golf_trip_rounds to authenticated;
grant select,insert,update on public.golf_trip_scores to authenticated;
create policy trip_roster_read on public.golf_trip_roster for select to authenticated using ((select private.current_player()) is not null);
create policy trip_roster_edit on public.golf_trip_roster for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy trip_round_read on public.golf_trip_rounds for select to authenticated using ((select private.current_player()) is not null);
create policy trip_round_edit on public.golf_trip_rounds for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy trip_score_read on public.golf_trip_scores for select to authenticated using ((select private.current_player()) is not null);
create policy trip_score_insert on public.golf_trip_scores for insert to authenticated with check ((select private.current_player()) is not null);
create policy trip_score_update on public.golf_trip_scores for update to authenticated using ((select private.current_player()) is not null) with check ((select private.current_player()) is not null);
-- Enforce score readiness and prevent score keys from being moved.
create function private.golf_trip_score_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_trip_rounds%rowtype;
begin
 if tg_op='UPDATE' and (new.round_id,new.slot,new.hole) is distinct from (old.round_id,old.slot,old.hole) then raise exception 'Score identity cannot change'; end if;
 perform pg_advisory_xact_lock(182736, new.round_id);
 select * into r from public.golf_trip_rounds where id=new.round_id;
 if not found or r.finalized or jsonb_array_length(r.roster)<>8 or jsonb_array_length(r.teams)=0 then raise exception 'Round is not open for scoring'; end if;
 if (r.format='scramble' and new.slot not between 9 and 10) or (r.format<>'scramble' and new.slot not between 1 and 8) then raise exception 'Invalid score slot'; end if;
 new.updated_at=now(); return new;
end $$;
create trigger golf_trip_score_guard before insert or update on public.golf_trip_scores for each row execute function private.golf_trip_score_guard();
-- Preserve the agreed roster/teams/handicaps once scoring starts. Admins may still close/reopen.
create function private.golf_trip_round_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(182736, old.id);
 if exists(select 1 from public.golf_trip_scores where round_id=old.id and strokes is not null) and (to_jsonb(new)-'finalized') is distinct from (to_jsonb(old)-'finalized') then raise exception 'Round setup is locked after scores are entered'; end if;
 return new;
end $$;
create trigger golf_trip_round_guard before update on public.golf_trip_rounds for each row execute function private.golf_trip_round_guard();
insert into public.golf_trip_roster(id) values(1);
insert into public.golf_trip_rounds(id,course,tee,rating,slope,yards,pars,si,format,games) values
(1,'The Dream','Blue',71.0,128,6322,array[5,4,4,4,3,4,4,3,5,4,5,3,4,4,4,5,3,4],array[9,7,5,3,13,11,15,17,1,12,10,16,6,14,4,8,18,2],'pairs',array['net','team','skins']),
(2,'Pineview Highlands','White',64.9,112,5475,array[4,4,5,3,4,4,3,4,5,4,5,4,4,3,4,4,3,4],array[3,11,5,1,7,9,13,15,17,2,18,4,8,12,10,6,16,14],'scramble',array['team']),
(3,'The Nightmare','Blue',71.4,130,6527,array[4,3,4,4,3,5,4,5,4,4,5,3,4,3,4,4,4,5],array[13,15,5,9,17,3,11,1,7,16,6,18,8,12,4,10,14,2],'fours',array['net','team','stableford','skins']);
