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
