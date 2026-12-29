-- Garage Golf: additive trip/game-only changes. No league tables or league auth changes.
alter table public.golf_trip_rounds drop constraint golf_trip_rounds_games_check;
alter table public.golf_trip_rounds add constraint golf_trip_rounds_games_check
 check(games <@ array['net','team','stableford','skins','wolf','quota','stjames','king','rabbit','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123','snake','camel','frog','gorilla']);
alter table public.golf_trip_rounds add column game_options jsonb not null default '{"net":true,"vegas_flip":false,"vegas_cap":30}'::jsonb
 check(jsonb_typeof(game_options)='object' and jsonb_typeof(game_options->'net') is not distinct from 'boolean' and jsonb_typeof(game_options->'vegas_flip') is not distinct from 'boolean' and jsonb_typeof(game_options->'vegas_cap') is not distinct from 'number' and (game_options->>'vegas_cap')::numeric between 0 and 99);
alter table public.golf_trip_rounds add column championship_game text
 check(championship_game is null or (championship_game=any(games) and championship_game in ('net','team','stableford','skins','wolf','quota','stjames','king','rabbit','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123')));
alter table public.golf_trip_scores
 add column putts smallint check(putts between 0 and 30),
 add column gir boolean,
 add column fairway_hit boolean,
 add column bunkers smallint check(bunkers between 0 and 30),
 add column water smallint check(water between 0 and 30),
 add column lost_balls smallint check(lost_balls between 0 and 30),
 add column trees smallint check(trees between 0 and 30),
 add constraint trip_putts_le_strokes check(putts is null or (strokes is not null and putts<=strokes));

-- Shared authenticated-member quick rounds, with immutable setup and separately saved hole cells.
create table public.golf_game_events(
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 1 and 100),
 course text not null check(char_length(course) between 1 and 100),
 play_date date not null,
 owner_id integer not null,
 created_at timestamptz not null default now(),
 roster jsonb not null check(jsonb_typeof(roster)='array' and jsonb_array_length(roster) between 2 and 8),
 teams jsonb not null check(jsonb_typeof(teams)='array'),
 pars integer[] not null check(cardinality(pars)=18 and pars <@ array[3,4,5,6] and array_position(pars,null) is null),
 si integer[] not null check(cardinality(si)=18 and si @> array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18]),
 games text[] not null check(cardinality(games)>0 and games <@ array['net','stableford','skins','quota','stjames','king','rabbit','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123','snake','camel','frog','gorilla']),
 game_options jsonb not null default '{"net":true,"vegas_flip":false,"vegas_cap":30}'::jsonb
 check(jsonb_typeof(game_options)='object' and jsonb_typeof(game_options->'net') is not distinct from 'boolean' and jsonb_typeof(game_options->'vegas_flip') is not distinct from 'boolean' and jsonb_typeof(game_options->'vegas_cap') is not distinct from 'number' and (game_options->>'vegas_cap')::numeric between 0 and 99),
 finalized boolean not null default false
);
create table public.golf_game_event_scores(
 event_id uuid not null references public.golf_game_events(id),
 slot int not null check(slot between 1 and 8),
 hole int not null check(hole between 1 and 18),
 strokes smallint check(strokes between 1 and 30),
 putts smallint check(putts between 0 and 30 and putts<=strokes),
 gir boolean,
 fairway_hit boolean,
 bunkers smallint check(bunkers between 0 and 30),
 water smallint check(water between 0 and 30),
 lost_balls smallint check(lost_balls between 0 and 30),
 trees smallint check(trees between 0 and 30),
 updated_at timestamptz not null default now(),
 primary key(event_id,slot,hole),
 check(putts is null or strokes is not null)
);
alter table public.golf_game_events enable row level security;
alter table public.golf_game_event_scores enable row level security;
revoke all on public.golf_game_events,public.golf_game_event_scores from anon,authenticated;
grant select,insert on public.golf_game_events to authenticated;
grant update(finalized) on public.golf_game_events to authenticated;
grant select,insert,update on public.golf_game_event_scores to authenticated;
create policy game_event_read on public.golf_game_events for select to authenticated using ((select private.current_player()) is not null);
create policy game_event_create on public.golf_game_events for insert to authenticated with check (owner_id=(select private.current_player()) and not finalized);
create policy game_event_finalize on public.golf_game_events for update to authenticated
 using (owner_id=(select private.current_player()) or (select private.is_admin()))
 with check (owner_id=(select private.current_player()) or (select private.is_admin()));
create policy game_event_score_read on public.golf_game_event_scores for select to authenticated using ((select private.current_player()) is not null);
create policy game_event_score_insert on public.golf_game_event_scores for insert to authenticated with check ((select private.current_player()) is not null);
create policy game_event_score_update on public.golf_game_event_scores for update to authenticated using ((select private.current_player()) is not null) with check ((select private.current_player()) is not null);

create function private.golf_game_event_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare p jsonb; t jsonb; s jsonb; expected int[]; actual int[]; n int; names text[]; ph numeric;
begin
 if tg_op='UPDATE' then
  perform pg_advisory_xact_lock(hashtextextended(old.id::text,9234));
  if new.finalized and not old.finalized and (select count(*) from public.golf_game_event_scores where event_id=old.id and strokes is not null)<>jsonb_array_length(old.roster)*18 then raise exception 'Complete all strokes before finalizing'; end if;
  return new;
 end if;
 n=jsonb_array_length(new.roster); expected=array(select generate_series(1,n)); actual=array[]::int[]; names=array[]::text[];
 for p in select value from jsonb_array_elements(new.roster) loop
  if jsonb_typeof(p)<>'object' or jsonb_typeof(p->'id') is distinct from 'number' or jsonb_typeof(p->'name') is distinct from 'string' or jsonb_typeof(p->'playing_handicap') is distinct from 'number' then raise exception 'Invalid player'; end if;
  ph=(p->>'playing_handicap')::numeric;
  if ph<>trunc(ph) or ph< -10 or ph>54 or char_length(trim(p->>'name')) not between 1 and 70 then raise exception 'Invalid player name or playing handicap'; end if;
  actual=array_append(actual,(p->>'id')::int); names=array_append(names,lower(trim(p->>'name')));
 end loop;
 if (select array_agg(x order by x) from unnest(actual) x)<>expected or (select count(distinct x) from unnest(names) x)<>n then raise exception 'Roster must use unique players and sequential slots'; end if;
 actual=array[]::int[];
 for t in select value from jsonb_array_elements(new.teams) loop
  if jsonb_typeof(t)<>'array' or jsonb_array_length(t)<>(case when n=8 then 4 else n end) then raise exception 'Invalid group size'; end if;
  for s in select value from jsonb_array_elements(t) loop actual=array_append(actual,(s#>>'{}')::int); end loop;
 end loop;
 if (select array_agg(x order by x) from unnest(actual) x) is distinct from expected then raise exception 'Each player must belong to one group'; end if;
 if n not in (4,8) and new.games && array['stjames','king','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123'] then raise exception 'Selected games require 4 or 8 players'; end if;
 if n not in (2,3,4,8) and 'rabbit'=any(new.games) then raise exception 'Rabbit requires 2, 3, 4 or 8 players'; end if;
 return new;
end $$;
create trigger golf_game_event_guard before insert or update on public.golf_game_events for each row execute function private.golf_game_event_guard();
create function private.golf_game_event_score_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_game_events%rowtype;
begin
 if tg_op='UPDATE' and (new.event_id,new.slot,new.hole) is distinct from (old.event_id,old.slot,old.hole) then raise exception 'Score identity cannot change'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.event_id::text,9234));
 select * into r from public.golf_game_events where id=new.event_id;
 if not found or r.finalized or not exists(select 1 from jsonb_array_elements(r.roster) p where (p->>'id')::int=new.slot) then raise exception 'Round is not open for this player'; end if;
 new.updated_at=clock_timestamp(); return new;
end $$;
create trigger golf_game_event_score_guard before insert or update on public.golf_game_event_scores for each row execute function private.golf_game_event_score_guard();
