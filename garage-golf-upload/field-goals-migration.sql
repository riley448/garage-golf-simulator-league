-- One optional SkyTrak Split the Uprights score per member and league week.
-- No pre-existing tables, scores, handicaps, or accounts are modified.
create table public.league_field_goals (
  player_id integer not null references public.players(id),
  week integer not null references public.weeks(week),
  score integer not null check (score between 0 and 72),
  primary key (player_id, week)
);
create index league_field_goals_week_idx on public.league_field_goals(week);
alter table public.league_field_goals enable row level security;
revoke all on public.league_field_goals from public, anon, authenticated;
grant select on public.league_field_goals to anon, authenticated;
grant insert, update on public.league_field_goals to authenticated;
create policy field_goals_read on public.league_field_goals
  for select to anon, authenticated using (true);
create policy field_goals_insert on public.league_field_goals
  for insert to authenticated with check (
    (player_id = (select private.current_player()) or (select private.is_admin()))
    and exists (select 1 from public.weeks w where w.week = league_field_goals.week and w.is_open and not coalesce(w.finalized,false))
  );
create policy field_goals_update on public.league_field_goals
  for update to authenticated using (
    (player_id = (select private.current_player()) or (select private.is_admin()))
    and exists (select 1 from public.weeks w where w.week = league_field_goals.week and w.is_open and not coalesce(w.finalized,false))
  ) with check (
    (player_id = (select private.current_player()) or (select private.is_admin()))
    and exists (select 1 from public.weeks w where w.week = league_field_goals.week and w.is_open and not coalesce(w.finalized,false))
  );
create function private.field_goal_immutable_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.player_id is distinct from old.player_id or new.week is distinct from old.week then
    raise exception 'A field goal result cannot be moved to a different player or week';
  end if;
  return new;
end;
$$;
revoke all on function private.field_goal_immutable_identity() from public, anon, authenticated;
create trigger field_goal_immutable_identity before update on public.league_field_goals
  for each row execute function private.field_goal_immutable_identity();
