create or replace function private.set_trip_ryder(config jsonb) returns void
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
