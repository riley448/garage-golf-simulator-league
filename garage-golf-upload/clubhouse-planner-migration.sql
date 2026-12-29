-- Additive clubhouse records; existing simulator league, auth, games and trip tables are unchanged.
create table public.golf_club_groups (
 id uuid primary key default gen_random_uuid(),
 owner_id integer not null references public.players(id),
 name text not null check (char_length(trim(name)) between 1 and 80),
 kind text not null check (kind in ('group','trip')),
 member_ids integer[] not null check (cardinality(member_ids) between 1 and 100 and array_position(member_ids,null) is null and owner_id=any(member_ids)),
 notes text not null default '' check (char_length(notes)<=1500),
 created_at timestamptz not null default now()
);
create table public.golf_club_outings (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.golf_club_groups(id),
 title text not null check(char_length(trim(title)) between 1 and 100),
 course text not null check(char_length(trim(course)) between 1 and 100),
 play_date date not null,
 tee_time time,
 tees text not null default '' check(char_length(tees)<=70),
 game text not null default 'net' check(char_length(game) between 1 and 40),
 notes text not null default '' check(char_length(notes)<=1500),
 score_event_id uuid references public.golf_game_events(id),
 cancelled boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.golf_club_rsvps (
 outing_id uuid not null references public.golf_club_outings(id),
 player_id integer not null references public.players(id),
 status text not null check(status in ('in','maybe','out')),
 primary key(outing_id,player_id)
);
create table public.golf_round_journal (
 id uuid primary key default gen_random_uuid(),
 player_id integer not null references public.players(id),
 course text not null check(char_length(trim(course)) between 1 and 100),
 play_date date not null,
 holes integer not null check(holes in (9,18)),
 gross integer not null check(gross between holes and 300),
 par integer check(par between holes*3 and holes*6),
 putts integer check(putts between 0 and gross),
 gir integer check(gir between 0 and holes),
 fairways integer check(fairways between 0 and holes),
 rating integer check(rating between 1 and 10),
 conditions text not null default '' check(char_length(conditions)<=150),
 notes text not null default '' check(char_length(notes)<=1500),
 archived boolean not null default false,
 created_at timestamptz not null default now()
);
create index golf_club_groups_members on public.golf_club_groups using gin (member_ids);
create index golf_club_outings_group_date on public.golf_club_outings(group_id,play_date);
create index golf_round_journal_player_date on public.golf_round_journal(player_id,play_date desc);
alter table public.golf_club_groups enable row level security;
alter table public.golf_club_outings enable row level security;
alter table public.golf_club_rsvps enable row level security;
alter table public.golf_round_journal enable row level security;
revoke all on public.golf_club_groups,public.golf_club_outings,public.golf_club_rsvps,public.golf_round_journal from anon,authenticated;
grant select,insert on public.golf_club_groups to authenticated;
grant update(name,member_ids,notes) on public.golf_club_groups to authenticated;
grant select,insert on public.golf_club_outings to authenticated;
grant update(title,course,play_date,tee_time,tees,game,notes,score_event_id,cancelled) on public.golf_club_outings to authenticated;
grant select,insert on public.golf_club_rsvps to authenticated;
grant update(status) on public.golf_club_rsvps to authenticated;
grant select,insert on public.golf_round_journal to authenticated;
grant update(course,play_date,holes,gross,par,putts,gir,fairways,rating,conditions,notes,archived) on public.golf_round_journal to authenticated;
create policy clubhouse_groups_read on public.golf_club_groups for select to authenticated
 using ((select private.current_player())=any(member_ids));
create policy clubhouse_groups_create on public.golf_club_groups for insert to authenticated
 with check (owner_id=(select private.current_player()) and owner_id=any(member_ids) and member_ids <@ array(select id from public.players));
create policy clubhouse_groups_edit on public.golf_club_groups for update to authenticated
 using (owner_id=(select private.current_player()))
 with check(owner_id=(select private.current_player()) and owner_id=any(member_ids) and member_ids <@ array(select id from public.players));
create policy clubhouse_outings_read on public.golf_club_outings for select to authenticated
 using (exists(select 1 from public.golf_club_groups g where g.id=group_id));
create policy clubhouse_outings_create on public.golf_club_outings for insert to authenticated
 with check (exists(select 1 from public.golf_club_groups g where g.id=group_id and g.owner_id=(select private.current_player())) and score_event_id is null);
create policy clubhouse_outings_edit on public.golf_club_outings for update to authenticated
 using (exists(select 1 from public.golf_club_groups g where g.id=group_id and g.owner_id=(select private.current_player())))
 with check (exists(select 1 from public.golf_club_groups g where g.id=group_id and g.owner_id=(select private.current_player())) and
 (score_event_id is null or exists(select 1 from public.golf_game_events e where e.id=score_event_id and e.owner_id=(select private.current_player()))));
create policy clubhouse_rsvps_read on public.golf_club_rsvps for select to authenticated
 using (exists(select 1 from public.golf_club_outings o join public.golf_club_groups g on g.id=o.group_id where o.id=outing_id and player_id=any(g.member_ids)));
create policy clubhouse_rsvps_create on public.golf_club_rsvps for insert to authenticated
 with check (player_id=(select private.current_player()) and exists(select 1 from public.golf_club_outings o where o.id=outing_id and not o.cancelled));
create policy clubhouse_rsvps_edit on public.golf_club_rsvps for update to authenticated
 using (player_id=(select private.current_player()) and exists(select 1 from public.golf_club_outings o where o.id=outing_id and not o.cancelled))
 with check (player_id=(select private.current_player()) and exists(select 1 from public.golf_club_outings o where o.id=outing_id and not o.cancelled));
create policy journal_read on public.golf_round_journal for select to authenticated using (player_id=(select private.current_player()));
create policy journal_create on public.golf_round_journal for insert to authenticated with check (player_id=(select private.current_player()));
create policy journal_edit on public.golf_round_journal for update to authenticated using (player_id=(select private.current_player())) with check (player_id=(select private.current_player()));
