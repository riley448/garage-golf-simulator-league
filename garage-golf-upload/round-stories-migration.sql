-- Additive shared social snapshots. Existing scores are not modified.
create table public.golf_round_stories (
 id uuid primary key default gen_random_uuid(),
 player_id integer not null references public.players(id),
 course text not null check (char_length(trim(course)) between 1 and 120),
 tee text not null default '' check (char_length(tee)<=70),
 play_date date,
 round_type text not null check (round_type in ('outdoor','simulator')),
 holes integer not null check (holes in (9,18)),
 start_hole integer not null check (start_hole=1 or (start_hole=10 and holes=9)),
 gross integer not null check (gross between holes and holes*50),
 par integer check (par between holes*3 and holes*6),
 scores integer[] check (scores is null or (cardinality(scores)=holes and array_position(scores,null) is null and 1<=all(scores) and 50>=all(scores))),
 pars integer[] check (pars is null or (cardinality(pars)=holes and array_position(pars,null) is null and pars <@ array[3,4,5,6])),
 putts integer check (putts between 0 and gross),
 putts_n integer check (putts_n between 1 and holes),
 gir integer check (gir>=0 and gir<=gir_n),
 gir_n integer check (gir_n between 1 and holes),
 fir integer check (fir>=0 and fir<=fir_n),
 fir_n integer check (fir_n between 1 and holes),
 caption text not null default '' check (char_length(caption)<=240),
 theme text not null default 'heritage' check (theme in ('heritage','twilight')),
 photo_data text check (photo_data is null or (length(photo_data)<=480000 and photo_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')),
 created_at timestamptz not null default now(),
 check ((putts is null)=(putts_n is null)),
 check ((gir is null)=(gir_n is null)),
 check ((fir is null)=(fir_n is null))
);
create index golf_round_stories_recent on public.golf_round_stories(created_at desc,id desc);
create index golf_round_stories_owner on public.golf_round_stories(player_id);
alter table public.golf_round_stories enable row level security;
revoke all on public.golf_round_stories from public,anon,authenticated;
grant select,insert,delete on public.golf_round_stories to authenticated;
create policy stories_members_read on public.golf_round_stories for select to authenticated using ((select private.current_player()) is not null);
create policy stories_author_insert on public.golf_round_stories for insert to authenticated with check (player_id=(select private.current_player()));
create policy stories_author_delete on public.golf_round_stories for delete to authenticated using (player_id=(select private.current_player()));