-- Additive clubhouse expansion. No changes to existing league, data, auth or score tables.
create table public.golf_training_sessions (
 id uuid primary key default gen_random_uuid(), player_id integer not null references public.players(id),
 played_on date not null, challenge text not null check(challenge in ('wedge','fairway','approach','putting','uprights','combine')),
 score integer not null check(score>=0 and score<=case challenge when 'combine' then 40 when 'uprights' then 72 else 10 end),
 environment text not null check(environment in ('simulator','outdoor','practice_green')),
 notes text not null default '' check(char_length(notes)<=400), shared boolean not null default false,
 created_at timestamptz not null default now()
);
create index training_owner_date on public.golf_training_sessions(player_id,played_on desc);
create index training_shared_challenge on public.golf_training_sessions(challenge,played_on desc) where shared;
alter table public.golf_training_sessions enable row level security;
revoke all on public.golf_training_sessions from public,anon,authenticated;
grant select,insert,delete on public.golf_training_sessions to authenticated;
create policy training_read on public.golf_training_sessions for select to authenticated using(player_id=(select private.current_player()) or (shared and (select private.current_player()) is not null));
create policy training_insert on public.golf_training_sessions for insert to authenticated with check(player_id=(select private.current_player()));
create policy training_delete on public.golf_training_sessions for delete to authenticated using(player_id=(select private.current_player()));

create table public.golf_range_shots(
 id uuid primary key default gen_random_uuid(), player_id integer not null references public.players(id), session_id uuid not null,
 played_on date not null, club text not null check(char_length(trim(club)) between 1 and 30),
 carry numeric(6,1) check(carry between 0 and 500), total numeric(6,1) check(total between 0 and 600),
 offline numeric(6,1) check(offline between -200 and 200), source text not null check(source in ('manual','csv')),
 created_at timestamptz not null default now(), check(carry is not null or total is not null)
);
create index range_shots_owner_date on public.golf_range_shots(player_id,played_on desc);
create index range_shots_session on public.golf_range_shots(player_id,session_id);
alter table public.golf_range_shots enable row level security;
revoke all on public.golf_range_shots from public,anon,authenticated;
grant select,insert,delete on public.golf_range_shots to authenticated;
create policy range_read on public.golf_range_shots for select to authenticated using(player_id=(select private.current_player()));
create policy range_insert on public.golf_range_shots for insert to authenticated with check(player_id=(select private.current_player()));
create policy range_delete on public.golf_range_shots for delete to authenticated using(player_id=(select private.current_player()));

create table public.golf_story_likes(
 story_id uuid not null references public.golf_round_stories(id) on delete cascade,
 player_id integer not null references public.players(id), created_at timestamptz not null default now(),
 primary key(story_id,player_id)
);
create index story_likes_player on public.golf_story_likes(player_id);
alter table public.golf_story_likes enable row level security;
revoke all on public.golf_story_likes from public,anon,authenticated;
grant select,insert,delete on public.golf_story_likes to authenticated;
create policy likes_read on public.golf_story_likes for select to authenticated using((select private.current_player()) is not null);
create policy likes_add on public.golf_story_likes for insert to authenticated with check(player_id=(select private.current_player()));
create policy likes_remove on public.golf_story_likes for delete to authenticated using(player_id=(select private.current_player()));

create table public.golf_story_comments(
 id uuid primary key default gen_random_uuid(), story_id uuid not null references public.golf_round_stories(id) on delete cascade,
 player_id integer not null references public.players(id), body text not null check(char_length(trim(body)) between 1 and 500), created_at timestamptz not null default now()
);
create index story_comments_story on public.golf_story_comments(story_id,created_at);
create index story_comments_player on public.golf_story_comments(player_id);
alter table public.golf_story_comments enable row level security;
revoke all on public.golf_story_comments from public,anon,authenticated;
grant select,insert,delete on public.golf_story_comments to authenticated;
create policy comments_read on public.golf_story_comments for select to authenticated using((select private.current_player()) is not null);
create policy comments_add on public.golf_story_comments for insert to authenticated with check(player_id=(select private.current_player()));
create policy comments_remove on public.golf_story_comments for delete to authenticated using(player_id=(select private.current_player()));

create table public.golf_club_trip_expenses(
 id uuid primary key default gen_random_uuid(), group_id uuid not null references public.golf_club_groups(id),
 payer_id integer not null references public.players(id), description text not null check(char_length(trim(description)) between 1 and 100),
 amount_cents integer not null check(amount_cents between 1 and 10000000),
 split_ids integer[] not null check(cardinality(split_ids) between 1 and 50 and array_position(split_ids,null) is null),
 created_at timestamptz not null default now()
);
create index trip_expenses_group on public.golf_club_trip_expenses(group_id,created_at desc);
create index trip_expenses_payer on public.golf_club_trip_expenses(payer_id);
alter table public.golf_club_trip_expenses enable row level security;
revoke all on public.golf_club_trip_expenses from public,anon,authenticated;
grant select,insert,delete on public.golf_club_trip_expenses to authenticated;
create policy expenses_read on public.golf_club_trip_expenses for select to authenticated using(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.kind='trip' and (select private.current_player())=any(g.member_ids)));
create policy expenses_add on public.golf_club_trip_expenses for insert to authenticated with check(payer_id=(select private.current_player()) and exists(select 1 from public.golf_club_groups g where g.id=group_id and g.kind='trip' and payer_id=any(g.member_ids) and split_ids <@ g.member_ids));
create policy expenses_remove on public.golf_club_trip_expenses for delete to authenticated using(payer_id=(select private.current_player()) and exists(select 1 from public.golf_club_groups g where g.id=group_id and payer_id=any(g.member_ids)));

create table public.golf_club_trip_cups(
 group_id uuid primary key references public.golf_club_groups(id), team_a integer[] not null, team_b integer[] not null,
 check(cardinality(team_a) between 1 and 25 and cardinality(team_b) between 1 and 25 and not(team_a && team_b) and array_position(team_a,null) is null and array_position(team_b,null) is null),
 created_at timestamptz not null default now()
);
alter table public.golf_club_trip_cups enable row level security;
revoke all on public.golf_club_trip_cups from public,anon,authenticated;
grant select,insert on public.golf_club_trip_cups to authenticated;
create policy cups_read on public.golf_club_trip_cups for select to authenticated using(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.kind='trip' and (select private.current_player())=any(g.member_ids)));
create policy cups_add on public.golf_club_trip_cups for insert to authenticated with check(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.kind='trip' and g.owner_id=(select private.current_player()) and team_a <@ g.member_ids and team_b <@ g.member_ids and g.member_ids <@ (team_a||team_b)));

create table public.golf_club_trip_matches(
 id uuid primary key default gen_random_uuid(), group_id uuid not null references public.golf_club_trip_cups(group_id),
 label text not null check(char_length(trim(label)) between 1 and 120),
 point_value integer not null default 1 check(point_value between 1 and 5),
 result text not null default 'pending' check(result in ('pending','a','b','half')),
 created_at timestamptz not null default now()
);
create index trip_matches_cup on public.golf_club_trip_matches(group_id,created_at);
alter table public.golf_club_trip_matches enable row level security;
revoke all on public.golf_club_trip_matches from public,anon,authenticated;
grant select,insert,delete on public.golf_club_trip_matches to authenticated;
grant update(result) on public.golf_club_trip_matches to authenticated;
create policy matches_read on public.golf_club_trip_matches for select to authenticated using(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.kind='trip' and (select private.current_player())=any(g.member_ids)));
create policy matches_add on public.golf_club_trip_matches for insert to authenticated with check(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.kind='trip' and g.owner_id=(select private.current_player())));
create policy matches_edit on public.golf_club_trip_matches for update to authenticated using(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.owner_id=(select private.current_player()))) with check(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.owner_id=(select private.current_player())));
create policy matches_delete on public.golf_club_trip_matches for delete to authenticated using(exists(select 1 from public.golf_club_groups g where g.id=group_id and g.owner_id=(select private.current_player())));

-- Enforce unique split participants and team identities at the database boundary.
create function private.golf_plus_unique_members() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_table_name='golf_club_trip_expenses' then
  if cardinality(new.split_ids)<>(select count(distinct i) from unnest(new.split_ids) i) then raise exception 'Split participants must be unique'; end if;
 else
  if cardinality(new.team_a)<>(select count(distinct i) from unnest(new.team_a) i) or cardinality(new.team_b)<>(select count(distinct i) from unnest(new.team_b) i) or abs(cardinality(new.team_a)-cardinality(new.team_b))>1 then raise exception 'Teams must be unique and balanced in number';end if;
 end if;
 return new;
end $$;
revoke all on function private.golf_plus_unique_members() from public,anon,authenticated;
create trigger expenses_unique_members before insert on public.golf_club_trip_expenses for each row execute function private.golf_plus_unique_members();
create trigger cup_unique_members before insert on public.golf_club_trip_cups for each row execute function private.golf_plus_unique_members();
