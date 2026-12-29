-- Additive upgrades to trip and shared games only; simulator tables untouched.
alter table public.golf_trip_roster add column ryder jsonb check(ryder is null or jsonb_typeof(ryder)='object');
-- Prevent direct writes to the configuration; RPC validates and synchronizes teams.
revoke update on public.golf_trip_roster from authenticated;
grant update(roster) on public.golf_trip_roster to authenticated;
create function private.set_trip_ryder(config jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare rr jsonb; a jsonb; b jsonb; d jsonb; s jsonb; n jsonb; r record; i int; ids int[]; firsts int[]; seconds int[];
begin
 if auth.uid() is null or private.is_admin() is not true then raise exception 'Trip administrator required'; end if;
 for i in 1..3 loop perform pg_advisory_xact_lock(182736,i); end loop;
 if exists(select 1 from public.golf_trip_rounds where finalized) or exists(select 1 from public.golf_trip_scores where strokes is not null) or exists(select 1 from public.golf_trip_wolf) or exists(select 1 from public.golf_trip_contest_results) then raise exception 'Ryder teams are locked after any trip scoring starts'; end if;
 select roster into rr from public.golf_trip_roster where id=1 for update;
 if config is null then update public.golf_trip_roster set ryder=null where id=1;return;end if;
 if jsonb_array_length(rr)<>8 or jsonb_typeof(config) is distinct from 'object' or jsonb_typeof(config->'names') is distinct from 'array' or jsonb_array_length(config->'names')<>2 or exists(select 1 from jsonb_array_elements_text(config->'names') x where char_length(trim(x)) not between 1 and 35) or config->'names'->>0=config->'names'->>1 then raise exception 'Enter eight golfers and two distinct team names'; end if;
 a=config->'teams'->0;b=config->'teams'->1;d=config->'dream';s=config->'singles';n=config->'nightmare';
 if jsonb_typeof(a) is distinct from 'array' or jsonb_typeof(b) is distinct from 'array' or jsonb_typeof(d) is distinct from 'array' or jsonb_typeof(s) is distinct from 'array' or jsonb_typeof(n) is distinct from 'array' or jsonb_array_length(a)<>4 or jsonb_array_length(b)<>4 or jsonb_array_length(d)<>4 or jsonb_array_length(s)<>4 or jsonb_array_length(n)<>2 then raise exception 'Invalid Ryder format';end if;
 select array_agg(x::int order by x::int) into ids from jsonb_array_elements_text(a||b) x;
 if ids is distinct from array[1,2,3,4,5,6,7,8] then raise exception 'Every golfer must belong to exactly one team'; end if;
 if exists(select 1 from jsonb_array_elements(d) x where jsonb_array_length(x)<>2) or exists(select 1 from jsonb_array_elements(s) x where jsonb_array_length(x)<>2) then raise exception 'Invalid match size';end if;
 if not (a @> ((d->0)||(d->2)) and ((d->0)||(d->2)) @> a and b @> ((d->1)||(d->3)) and ((d->1)||(d->3)) @> b) then raise exception 'Dream matches must use all members of each team exactly once';end if;
 select array_agg((x->>0)::int order by (x->>0)::int),array_agg((x->>1)::int order by (x->>1)::int) into firsts,seconds from jsonb_array_elements(s) x;
 if firsts is distinct from (select array_agg(x::int order by x::int) from jsonb_array_elements_text(a) x) or seconds is distinct from (select array_agg(x::int order by x::int) from jsonb_array_elements_text(b) x) then raise exception 'Singles must use each golfer exactly once';end if;
 if n is distinct from jsonb_build_array((s->0)||(s->1),(s->2)||(s->3)) then raise exception 'Singles and foursomes must agree';end if;
 if exists(select 1 from public.golf_trip_rounds where format is distinct from case id when 1 then 'pairs' when 2 then 'scramble' else 'fours' end or ('wolf'=any(games) and wolf_variant='scramble')) then raise exception 'Use Dream pairs, Pineview scramble and Nightmare individual best-ball Wolf before enabling Ryder';end if;
 -- Clear old plan before changing round groups, then store approved config in this transaction.
 update public.golf_trip_roster set ryder=null where id=1;
 update public.golf_trip_rounds set teams=case id when 1 then d when 2 then config->'teams' else n end,roster=rr;
 update public.golf_trip_roster set ryder=config where id=1;
end $$;
revoke all on function private.set_trip_ryder(jsonb) from public,anon;
grant execute on function private.set_trip_ryder(jsonb) to authenticated;
create function public.set_trip_ryder(config jsonb) returns void language sql security invoker set search_path='' as $$ select private.set_trip_ryder(config) $$;
revoke all on function public.set_trip_ryder(jsonb) from public,anon;
grant execute on function public.set_trip_ryder(jsonb) to authenticated;
-- Guard ordinary settings edits while a Ryder plan is active.
create function private.trip_ryder_round_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare cfg jsonb; rr jsonb;
begin
 select ryder,roster into cfg,rr from public.golf_trip_roster where id=1;
 if cfg is not null and (new.roster is distinct from rr or new.teams is distinct from case new.id when 1 then cfg->'dream' when 2 then cfg->'teams' else cfg->'nightmare' end or new.format is distinct from case new.id when 1 then 'pairs' when 2 then 'scramble' else 'fours' end or ('wolf'=any(new.games) and new.wolf_variant='scramble')) then raise exception 'Ryder teams and formats are locked'; end if;
 return new;
end $$;
create trigger trip_ryder_round_guard before update on public.golf_trip_rounds for each row execute function private.trip_ryder_round_guard();
create function private.trip_ryder_roster_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.ryder is not null and new.roster is distinct from old.roster then raise exception 'Disable Ryder before changing the trip roster';end if;return new;
end $$;
create trigger trip_ryder_roster_guard before update on public.golf_trip_roster for each row execute function private.trip_ryder_roster_guard();

-- Existing rows are retained; add game-specific observations to each score.
alter table public.golf_game_event_scores add column extra jsonb not null default '{}'::jsonb check(jsonb_typeof(extra)='object' and octet_length(extra::text)<2048);
alter table public.golf_game_events drop constraint golf_game_events_games_check;
alter table public.golf_game_events add constraint golf_game_events_games_check check(cardinality(games)>0 and games <@ array['net','stableford','skins','quota','stjames','king','rabbit','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123','snake','camel','frog','gorilla','team','chapman','shamble','wolf','hammer','bingo','bisque','poker','wad','umbrella','ctp','putt','drive','sandie','arnie','greenie','chipin','bounce']);
create or replace function private.golf_game_event_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare p jsonb; t jsonb; s jsonb; expected int[]; actual int[]; n int; names text[]; ph numeric; k text; shared jsonb; reps int[];
begin
 if tg_op='UPDATE' then
  perform pg_advisory_xact_lock(hashtextextended(old.id::text,9234));
  if new.finalized and not old.finalized then
   if (select count(*) from public.golf_game_event_scores where event_id=old.id and strokes is not null)<>(case when old.game_options->>'primary' in ('team','chapman') then jsonb_array_length(old.game_options->'shared_teams') else jsonb_array_length(old.roster) end)*18 then raise exception 'Complete all strokes before finalizing'; end if;
   k=old.game_options->>'primary';
   if exists(select 1 from public.golf_game_event_scores q where event_id=old.id and (case k when 'snake' then q.putts is null when 'camel' then q.bunkers is null when 'frog' then q.water is null when 'gorilla' then q.lost_balls is null when 'sandie' then q.bunkers is null when 'poker' then q.putts is null or (q.hole=18 and q.extra->>'place' is null) when 'umbrella' then q.gir is null or q.extra->>'approach' is null when 'bingo' then q.extra->>'bingo' is null when 'bisque' then q.extra->>'bisque' is null when 'wad' then q.extra->>'putt_distance' is null or q.extra->>'chip' is null when 'putt' then q.extra->>'putt_distance' is null when 'chipin' then q.extra->>'chip' is null when 'arnie' then old.pars[q.hole]>3 and q.extra->>'arnie' is null when 'greenie' then old.pars[q.hole]=3 and q.extra->>'pin' is null else false end)) then raise exception 'Complete game-specific observations before finalizing';end if;
   if k='bingo' and exists(select 1 from jsonb_array_elements(old.teams) g cross join generate_series(1,18) h where (select sum((q.extra->>'bingo')::int) from public.golf_game_event_scores q where q.event_id=old.id and q.hole=h and g @> jsonb_build_array(q.slot))<>3) then raise exception 'Bingo Bango Bongo requires three points per group per hole';end if;
   if k='bisque' and exists(select 1 from jsonb_array_elements(old.roster) rp(value) where (select sum((q.extra->>'bisque')::int) from public.golf_game_event_scores q where q.event_id=old.id and q.slot=(rp.value->>'id')::int)>(rp.value->>'playing_handicap')::int-(select min((x->>'playing_handicap')::int) from jsonb_array_elements(old.roster) x)) then raise exception 'Bisque stroke budget exceeded';end if;
   if k='wolf' and exists(select 1 from jsonb_array_elements(old.teams) g cross join generate_series(1,18) h where not exists(select 1 from public.golf_game_event_scores q where q.event_id=old.id and q.hole=h and q.slot=(g->>((h-1)%4))::int and q.extra->>'wolf' is not null and ((q.extra->>'wolf')::int in (-1,0) or (g @> jsonb_build_array((q.extra->>'wolf')::int) and (q.extra->>'wolf')::int<>q.slot)))) then raise exception 'Every hole requires a valid Wolf choice';end if;
   if k='hammer' and exists(select 1 from jsonb_array_elements(old.teams) g cross join generate_series(1,18) h where not exists(select 1 from public.golf_game_event_scores q where q.event_id=old.id and q.hole=h and q.slot=(g->>0)::int and (q.extra->>'stake')::int in (1,2,4,8) and (q.extra->>'concede')::int in (0,1,2))) then raise exception 'Every hole requires Hammer value and concession result';end if;
   if k='king' and jsonb_array_length(old.roster)=3 and exists(select 1 from public.golf_game_event_scores q where event_id=old.id and q.extra->>'putt_distance' is null) then raise exception 'Enter putting distances for King tie breaks';end if;
   if k='ctp' and exists(select 1 from public.golf_game_event_scores q where event_id=old.id and q.hole in ((select min(i) from generate_series(1,9) i where old.pars[i]=3),(select min(i) from generate_series(10,18) i where old.pars[i]=3)) and q.extra->>'pin' is null) then raise exception 'Enter qualifying CTP results';end if;
   if k='drive' and exists(select 1 from public.golf_game_event_scores q where event_id=old.id and q.hole=(select min(i) from generate_series(1,18) i where old.pars[i]>=4) and q.extra->>'drive' is null) then raise exception 'Enter qualifying drive results';end if;
  end if;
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
 if n not in (4,8) and new.games && array['vegas','daytona','highlow','sixes','moneyball','best123','team','chapman','shamble','wolf','umbrella'] then raise exception 'Selected games require 4 or 8 players'; end if;
 if n not in (3,4,8) and new.games && array['king','stjames','bingo'] then raise exception 'Selected games require 3, 4 or 8 players';end if;
 if n not in (2,4,8) and new.games && array['nassau','match','hammer'] then raise exception 'Selected games require 2, 4 or 8 players';end if;
 if n<>2 and 'bisque'=any(new.games) then raise exception 'Bisque requires two golfers';end if;
 k=new.game_options->>'primary';
 if k is not null and (cardinality(new.games)<>1 or k<>new.games[1]) then raise exception 'Choose exactly one primary game';end if;
 if k is null and new.games && array['team','chapman','shamble','wolf','hammer','bingo','bisque','poker','wad','umbrella','ctp','putt','drive','sandie','arnie','greenie','chipin','bounce'] then raise exception 'Select a primary game';end if;
 if k in ('team','chapman') then
  shared=new.game_options->'shared_teams';actual=array[]::int[];
  if jsonb_typeof(shared) is distinct from 'array' then raise exception 'Shared-team setup required';end if;
  for t in select value from jsonb_array_elements(shared) loop
   if jsonb_typeof(t) is distinct from 'array' or jsonb_array_length(t)<>(case when k='team' and n=8 then 4 else 2 end) then raise exception 'Invalid shared team';end if;
   for s in select value from jsonb_array_elements(t) loop actual=array_append(actual,(s#>>'{}')::int);end loop;
  end loop;
  if (select array_agg(x order by x) from unnest(actual) x) is distinct from expected then raise exception 'Shared teams must partition roster';end if;
 end if;
 if k='ctp' and (not exists(select 1 from generate_series(1,9) i where new.pars[i]=3) or not exists(select 1 from generate_series(10,18) i where new.pars[i]=3)) then raise exception 'CTP requires a par 3 on each nine';end if;
 if k='drive' and not exists(select 1 from unnest(new.pars) pp(par) where pp.par>=4) then raise exception 'Driving contest requires par 4 or 5';end if;
 if n not in (2,3,4,8) and 'rabbit'=any(new.games) then raise exception 'Rabbit requires 2, 3, 4 or 8 players'; end if;
 return new;
end $$;
create or replace function private.golf_game_event_score_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_game_events%rowtype; t record; v numeric; lo int; hi int;
begin
 if tg_op='UPDATE' and (new.event_id,new.slot,new.hole) is distinct from (old.event_id,old.slot,old.hole) then raise exception 'Score identity cannot change'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.event_id::text,9234));
 select * into r from public.golf_game_events where id=new.event_id;
 if not found or r.finalized or not exists(select 1 from jsonb_array_elements(r.roster) p where (p->>'id')::int=new.slot) then raise exception 'Round is not open for this player'; end if;
 if r.game_options->>'primary' in ('team','chapman') and not exists(select 1 from jsonb_array_elements(r.game_options->'shared_teams') g where (g->>0)::int=new.slot) then raise exception 'Enter one score per shared team';end if;
 for t in select key,value from jsonb_each(new.extra) loop
  if t.key not in ('wolf','stake','concede','bingo','bisque','place','putt_distance','chip','approach','pin','drive','arnie') then raise exception 'Unknown game observation';end if;
  if t.value='null'::jsonb then continue;end if;
  if jsonb_typeof(t.value)<>'number' then raise exception 'Game observations must be numeric';end if;
  v=(t.value#>>'{}')::numeric;
  lo=case when t.key in ('wolf','approach','pin') then -1 when t.key in ('stake','place') then 1 else 0 end;
  hi=case t.key when 'wolf' then 8 when 'stake' then 8 when 'concede' then 2 when 'bingo' then 3 when 'bisque' then 64 when 'place' then jsonb_array_length(r.roster) when 'putt_distance' then 12000 when 'chip' then 1 when 'approach' then 12000 when 'pin' then 12000 when 'drive' then 600 when 'arnie' then 1 end;
  if v<>trunc(v) or v<lo or v>hi or (t.key='stake' and v not in (1,2,4,8)) then raise exception 'Invalid game observation';end if;
 end loop;
 new.updated_at=clock_timestamp(); return new;
end $$;
