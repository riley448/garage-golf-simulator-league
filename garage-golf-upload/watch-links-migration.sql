-- Additive, opt-in bearer links. Existing league, round, member and auth policies untouched.
create table public.golf_watch_links (
 scope text primary key check (scope='trip' or scope ~ '^game-[0-9a-f-]{36}$'),
 token uuid not null unique default gen_random_uuid(),
 created_at timestamptz not null default now()
);
alter table public.golf_watch_links enable row level security;
revoke all on public.golf_watch_links from public,anon,authenticated;
grant select,insert,delete on public.golf_watch_links to authenticated;
-- Only admin or actual event owner can create/read/revoke its link.
create policy watch_read on public.golf_watch_links for select to authenticated using (
 (select private.is_admin()) or exists (select 1 from public.golf_game_events e where 'game-'||e.id::text=scope and e.owner_id=(select private.current_player()))
);
create policy watch_create on public.golf_watch_links for insert to authenticated with check (
 (scope='trip' and (select private.is_admin())) or exists (select 1 from public.golf_game_events e where 'game-'||e.id::text=scope and (e.owner_id=(select private.current_player()) or (select private.is_admin())))
);
create policy watch_remove on public.golf_watch_links for delete to authenticated using (
 (select private.is_admin()) or exists (select 1 from public.golf_game_events e where 'game-'||e.id::text=scope and e.owner_id=(select private.current_player()))
);
create schema golf_watch_private;
revoke all on schema golf_watch_private from public,anon,authenticated;
-- Deliberate capability endpoint: the random token is the anonymous reader's authorization.
-- Do not expose table access, player accounts, emails, GHIN numbers, GPS, or owner_id.
create function golf_watch_private.golf_watch_snapshot(link_token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare target text; result jsonb; eid uuid;
begin
 select scope into target from public.golf_watch_links where token=link_token;
 if target is null then return null; end if;
 if target='trip' then
  select jsonb_build_object('kind','trip',
   'ryder',(select ryder from public.golf_trip_roster where id=1),
   'rounds',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'course',r.course,'tee',r.tee,'rating',r.rating,'slope',r.slope,'pars',r.pars,'si',r.si,'format',r.format,'games',r.games,'roster',coalesce((select jsonb_agg(jsonb_build_object('id',p->'id','name',p->'name','index',p->'index','course_handicap',p->'course_handicap','playing_handicap',p->'playing_handicap')) from jsonb_array_elements(r.roster) p),'[]'::jsonb),'teams',r.teams,'finalized',r.finalized,'game_options',r.game_options,'championship_game',r.championship_game,'wolf_variant',r.wolf_variant,'wolf_net',r.wolf_net,'wolf_points',r.wolf_points,'ctp_front_hole',r.ctp_front_hole,'ctp_back_hole',r.ctp_back_hole,'longest_putt_hole',r.longest_putt_hole) order by r.id) from public.golf_trip_rounds r),'[]'::jsonb),
   'scores',coalesce((select jsonb_agg(to_jsonb(s)-'updated_at') from public.golf_trip_scores s),'[]'::jsonb),
   'wolf',coalesce((select jsonb_agg(to_jsonb(w)-'updated_at') from public.golf_trip_wolf w),'[]'::jsonb),
   'contests',coalesce((select jsonb_agg(to_jsonb(c)-'updated_at') from public.golf_trip_contest_results c),'[]'::jsonb)) into result;
 else
  eid=substring(target from 6)::uuid;
  select jsonb_build_object('kind','game','round',jsonb_build_object(
   'id',r.id,'title',r.title,'course',r.course,'play_date',r.play_date,'roster',coalesce((select jsonb_agg(jsonb_build_object('id',p->'id','name',p->'name','index',p->'index','course_handicap',p->'course_handicap','playing_handicap',p->'playing_handicap')) from jsonb_array_elements(r.roster) p),'[]'::jsonb),'teams',r.teams,'pars',r.pars,'si',r.si,'games',r.games,'game_options',r.game_options,'finalized',r.finalized),
   'scores',coalesce((select jsonb_agg(to_jsonb(s)-'updated_at') from public.golf_game_event_scores s where event_id=eid),'[]'::jsonb))
   into result from public.golf_game_events r where r.id=eid;
 end if;
 return result;
end $$;
revoke all on function golf_watch_private.golf_watch_snapshot(uuid) from public,anon,authenticated;
grant usage on schema golf_watch_private to anon,authenticated;
grant execute on function golf_watch_private.golf_watch_snapshot(uuid) to anon,authenticated;
create function public.golf_watch_snapshot(link_token uuid) returns jsonb
 language sql stable security invoker set search_path='' as $$ select golf_watch_private.golf_watch_snapshot(link_token) $$;
revoke all on function public.golf_watch_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.golf_watch_snapshot(uuid) to anon,authenticated;
