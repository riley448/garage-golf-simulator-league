-- Wolf is an optional trip competition, independent of regular league scoring.
alter table public.golf_trip_rounds drop constraint golf_trip_rounds_games_check;
alter table public.golf_trip_rounds add constraint golf_trip_rounds_games_check
 check(games <@ array['net','stableford','skins','team','wolf']);
alter table public.golf_trip_rounds
 add column wolf_variant text not null default 'bestball' check(wolf_variant in ('bestball','scramble')),
 add column wolf_net boolean not null default true,
 add column wolf_points int[] not null default array[1,2,3]
 check(cardinality(wolf_points)=3 and array_position(wolf_points,null) is null and wolf_points[1] between 1 and 20 and wolf_points[2] between wolf_points[1] and 20 and wolf_points[3] between wolf_points[2] and 20),
 add column game_notes text not null default '' check(char_length(game_notes)<=3000),
 add constraint golf_trip_wolf_format check (not ('wolf'=any(games)) or (format='fours' and (wolf_variant='bestball' or games=array['wolf'])));
update public.golf_trip_rounds set games=array_append(games,'wolf') where id=3 and not ('wolf'=any(games));
create table public.golf_trip_wolf (
 round_id int not null references public.golf_trip_rounds(id),
 group_no int not null check(group_no between 1 and 2),
 hole int not null check(hole between 1 and 18),
 choice text not null check(choice in ('partner','lone','blind')),
 partner int check(partner between 1 and 8),
 wolf_score int check(wolf_score between 1 and 30),
 pack_score int check(pack_score between 1 and 30),
 updated_at timestamptz not null default now(),
 primary key(round_id,group_no,hole),
 check((choice='partner' and partner is not null) or (choice in ('lone','blind') and partner is null))
);
alter table public.golf_trip_wolf enable row level security;
revoke all on public.golf_trip_wolf from anon,authenticated;
grant select,insert,update on public.golf_trip_wolf to authenticated;
create policy wolf_read on public.golf_trip_wolf for select to authenticated using ((select private.current_player()) is not null);
create policy wolf_insert on public.golf_trip_wolf for insert to authenticated with check ((select private.current_player()) is not null);
create policy wolf_update on public.golf_trip_wolf for update to authenticated using ((select private.current_player()) is not null) with check ((select private.current_player()) is not null);
create function private.golf_trip_wolf_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_trip_rounds%rowtype; g jsonb; w int;
begin
 if tg_op='UPDATE' and (new.round_id,new.group_no,new.hole) is distinct from (old.round_id,old.group_no,old.hole) then raise exception 'Wolf score identity cannot change'; end if;
 perform pg_advisory_xact_lock(182736,new.round_id);
 select * into r from public.golf_trip_rounds where id=new.round_id;
 if not found or r.finalized or not ('wolf'=any(r.games)) or r.format<>'fours' or jsonb_array_length(r.roster)<>8 or jsonb_array_length(r.teams)<>2 then raise exception 'Wolf game is not open'; end if;
 g=r.teams->(new.group_no-1);
 if jsonb_array_length(g)<>4 then raise exception 'Wolf requires four golfers per group'; end if;
 w=(g->>((new.hole-1)%4))::int;
 if new.choice='partner' and (new.partner=w or not (g @> jsonb_build_array(new.partner))) then raise exception 'Partner must be another golfer in the group'; end if;
 if r.wolf_variant='bestball' and (new.wolf_score is not null or new.pack_score is not null) then raise exception 'Enter individual scores for best-ball Wolf'; end if;
 new.updated_at=now();return new;
end $$;
create trigger golf_trip_wolf_guard before insert or update on public.golf_trip_wolf for each row execute function private.golf_trip_wolf_guard();
create or replace function private.golf_trip_round_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(182736,old.id);
 if (exists(select 1 from public.golf_trip_scores where round_id=old.id and strokes is not null) or exists(select 1 from public.golf_trip_wolf where round_id=old.id)) and (to_jsonb(new)-'finalized') is distinct from (to_jsonb(old)-'finalized') then raise exception 'Round setup is locked after scoring or Wolf declarations begin'; end if;
 return new;
end $$;
create or replace function private.golf_trip_score_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.golf_trip_rounds%rowtype;
begin
 if tg_op='UPDATE' and (new.round_id,new.slot,new.hole) is distinct from (old.round_id,old.slot,old.hole) then raise exception 'Score identity cannot change'; end if;
 perform pg_advisory_xact_lock(182736,new.round_id);
 select * into r from public.golf_trip_rounds where id=new.round_id;
 if not found or r.finalized or jsonb_array_length(r.roster)<>8 or jsonb_array_length(r.teams)=0 then raise exception 'Round is not open for scoring'; end if;
 if 'wolf'=any(r.games) and r.wolf_variant='scramble' then raise exception 'Enter side scores in the Wolf scorecard'; end if;
 if (r.format='scramble' and new.slot not between 9 and 10) or (r.format<>'scramble' and new.slot not between 1 and 8) then raise exception 'Invalid score slot'; end if;
 new.updated_at=now();return new;
end $$;
