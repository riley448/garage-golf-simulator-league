-- Three individual side contests are independent from stroke, scramble and Wolf scoring.
alter table public.golf_trip_rounds
 add column ctp_front_hole integer,
 add column ctp_back_hole integer,
 add column longest_putt_hole integer;
update public.golf_trip_rounds
 set ctp_front_hole=case id when 1 then 5 when 2 then 4 when 3 then 2 end,
     ctp_back_hole=case id when 1 then 12 when 2 then 14 when 3 then 14 end,
     longest_putt_hole=18;
alter table public.golf_trip_rounds
 alter column ctp_front_hole set not null,
 alter column ctp_back_hole set not null,
 add constraint golf_trip_ctp_front_par3 check(ctp_front_hole between 1 and 9 and pars[ctp_front_hole]=3),
 add constraint golf_trip_ctp_back_par3 check(ctp_back_hole between 10 and 18 and pars[ctp_back_hole]=3),
 add constraint golf_trip_long_putt_hole check(longest_putt_hole is null or longest_putt_hole between 1 and 18);
create table public.golf_trip_contest_results(
 round_id integer not null references public.golf_trip_rounds(id),
 contest text not null check(contest in ('ctp_front','ctp_back','longest_putt')),
 slot integer not null check(slot between 1 and 8),
 hole integer check(hole between 1 and 18),
 distance_inches integer check(distance_inches between 0 and 12000),
 updated_at timestamptz not null default now(),
 primary key(round_id,contest,slot),
 check(distance_inches is null or (hole is not null and (contest<>'longest_putt' or distance_inches>0)))
);
alter table public.golf_trip_contest_results enable row level security;
revoke all on public.golf_trip_contest_results from anon,authenticated;
grant select,insert,update on public.golf_trip_contest_results to authenticated;
create policy trip_contest_read on public.golf_trip_contest_results for select to authenticated using ((select private.current_player()) is not null);
create policy trip_contest_insert on public.golf_trip_contest_results for insert to authenticated with check ((select private.current_player()) is not null);
create policy trip_contest_update on public.golf_trip_contest_results for update to authenticated using ((select private.current_player()) is not null) with check ((select private.current_player()) is not null);
create function private.golf_trip_contest_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_trip_rounds%rowtype; required_hole int;
begin
 if tg_op='UPDATE' and (new.round_id,new.contest,new.slot) is distinct from (old.round_id,old.contest,old.slot) then raise exception 'Contest result identity cannot change'; end if;
 perform pg_advisory_xact_lock(182736,new.round_id);
 select * into r from public.golf_trip_rounds where id=new.round_id;
 if not found or r.finalized or jsonb_array_length(r.roster)<>8 or not exists(select 1 from jsonb_array_elements(r.roster) p where (p->>'id')::int=new.slot) then raise exception 'Round is not open for contest scoring'; end if;
 required_hole=case new.contest when 'ctp_front' then r.ctp_front_hole when 'ctp_back' then r.ctp_back_hole else r.longest_putt_hole end;
 if required_hole is not null and new.hole is distinct from required_hole then raise exception 'Result must be from the designated contest hole'; end if;
 new.updated_at=now();return new;
end $$;
create trigger golf_trip_contest_guard before insert or update on public.golf_trip_contest_results for each row execute function private.golf_trip_contest_guard();
create or replace function private.golf_trip_round_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(182736,old.id);
 if (exists(select 1 from public.golf_trip_scores where round_id=old.id and strokes is not null) or exists(select 1 from public.golf_trip_wolf where round_id=old.id) or exists(select 1 from public.golf_trip_contest_results where round_id=old.id)) and (to_jsonb(new)-'finalized') is distinct from (to_jsonb(old)-'finalized') then raise exception 'Round setup is locked after scoring or contest entries begin'; end if;
 return new;
end $$;
