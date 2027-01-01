-- Isolated tournament data; existing league and trip tables are unchanged.
create table public.timbers_event (
 id smallint primary key check(id=1), roster jsonb not null, confirmed boolean not null default false,
 playoff text check(playoff ~ '^p[1-8]$'), version integer not null default 1,
 updated_at timestamptz not null default now(), updated_by uuid
);
create table public.timbers_rounds (
 round_no smallint primary key check(round_no between 1 and 3), config jsonb not null,
 state text not null default 'setup' check(state in ('setup','live','final')),
 version integer not null default 1, updated_at timestamptz not null default now(),updated_by uuid
);
create table public.timbers_scores (
 round_no smallint not null references public.timbers_rounds(round_no), group_no smallint not null,
 hole_no smallint not null check(hole_no between 1 and 18),payload jsonb not null,
 version integer not null default 1, updated_at timestamptz not null default now(), updated_by uuid,
 primary key(round_no,group_no,hole_no), check(group_no between 0 and case when round_no=2 then 3 else 1 end)
);
create table public.timbers_bonuses (
 round_no smallint not null references public.timbers_rounds(round_no), kind text not null check(kind in ('ctp','ld')),
 winners jsonb not null, measurement text not null default '' check(length(measurement)<=100),
 version integer not null default 1, updated_at timestamptz not null default now(),updated_by uuid,
 primary key(round_no,kind)
);
create table public.timbers_audit (
 id bigint generated always as identity primary key, entity text not null, changed_at timestamptz not null default now(),
 changed_by uuid, old_data jsonb, new_data jsonb
);
alter table public.timbers_event enable row level security;
alter table public.timbers_rounds enable row level security;
alter table public.timbers_scores enable row level security;
alter table public.timbers_bonuses enable row level security;
alter table public.timbers_audit enable row level security;
do $$ declare t text; begin
 foreach t in array array['timbers_event','timbers_rounds','timbers_scores','timbers_bonuses','timbers_audit'] loop
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 if t='timbers_audit' then execute format('create policy timbers_read on public.%I for select to authenticated using ((select private.is_admin()))',t); else execute format('create policy timbers_read on public.%I for select to authenticated using ((select private.current_player()) is not null)',t); end if;
 end loop;
 foreach t in array array['timbers_event','timbers_rounds'] loop
 execute format('grant update on public.%I to authenticated',t);
 execute format('create policy timbers_admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))',t);
 end loop;
 foreach t in array array['timbers_scores','timbers_bonuses'] loop
 execute format('grant insert,update on public.%I to authenticated',t);
 execute format('create policy timbers_member_insert on public.%I for insert to authenticated with check ((select private.current_player()) is not null)',t);
 execute format('create policy timbers_member_update on public.%I for update to authenticated using ((select private.current_player()) is not null) with check ((select private.current_player()) is not null)',t);
 end loop;
end $$;
-- Set server timestamps, increment versions, preserve original keys, and reject finalized edits.
create function private.timbers_write_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare rr public.timbers_rounds%rowtype; g jsonb; x text; p jsonb; s jsonb; seen integer; n integer; grp integer;
begin
 if tg_op='UPDATE' then
   if tg_table_name='timbers_event' and to_jsonb(new)->'id'<>to_jsonb(old)->'id' then raise exception 'Immutable event'; end if;
   if tg_table_name='timbers_rounds' and to_jsonb(new)->'round_no'<>to_jsonb(old)->'round_no' then raise exception 'Immutable round'; end if;
   if tg_table_name='timbers_scores' and (to_jsonb(new)->'round_no',to_jsonb(new)->'group_no',to_jsonb(new)->'hole_no')<>(to_jsonb(old)->'round_no',to_jsonb(old)->'group_no',to_jsonb(old)->'hole_no') then raise exception 'Immutable score key'; end if;
   if tg_table_name='timbers_bonuses' and (to_jsonb(new)->'round_no',to_jsonb(new)->'kind')<>(to_jsonb(old)->'round_no',to_jsonb(old)->'kind') then raise exception 'Immutable bonus key'; end if;
   new.version=old.version+1;
 else new.version=1; end if;
 new.updated_at=now();new.updated_by=auth.uid();
 if tg_table_name='timbers_event' then
   if (new.roster is distinct from old.roster or new.confirmed is distinct from old.confirmed) and exists(select 1 from public.timbers_rounds where state<>'setup') then raise exception 'Roster and handicaps locked after first start'; end if;
   if jsonb_typeof(new.roster)<>'array' or jsonb_array_length(new.roster)<>8 then raise exception 'Eight golfers required'; end if;
   if new.confirmed then
     for n in 0..7 loop p=new.roster->n;
       if p->>'id' is distinct from ('p'||(n+1)::text) or coalesce(btrim(p->>'name'),'')='' or p->>'name' ~* '^golfer [0-9]+$' or jsonb_typeof(p->'index') is distinct from 'number' or (p->>'index')::numeric not between -10 and 54 then raise exception 'Invalid golfer name or handicap'; end if;
     end loop;
     if (select count(distinct lower(btrim(value->>'name'))) from jsonb_array_elements(new.roster))<>8 then raise exception 'Names must be unique'; end if;
   end if;
   if new.playoff is distinct from old.playoff and exists(select 1 from public.timbers_rounds where state<>'final') then raise exception 'Playoff requires all rounds finalized'; end if;
 elsif tg_table_name='timbers_rounds' then
   if old.state<>'setup' and new.config is distinct from old.config then raise exception 'Round setup is locked'; end if;
   if new.state='setup' and old.state<>'setup' then raise exception 'Cannot reset a started round'; end if;
   if new.state='live' and old.state='setup' then
     perform 1 from public.timbers_event where id=1 and confirmed for share;
     if not found then raise exception 'Confirm roster first'; end if;
     p=new.config;
     if p->>'confirmed' is distinct from 'true' then raise exception 'Confirm official card first'; end if;
     if jsonb_typeof(p) is distinct from 'object' or coalesce(btrim(p->>'course'),'')='' or coalesce(btrim(p->>'tee'),'')='' or jsonb_typeof(p->'pars') is distinct from 'array' or jsonb_typeof(p->'si') is distinct from 'array' or jsonb_typeof(p->'yd') is distinct from 'array' or jsonb_typeof(p->'groups') is distinct from 'array' or jsonb_typeof(p->'par') is distinct from 'number' or jsonb_typeof(p->'slope') is distinct from 'number' or jsonb_typeof(p->'rating') is distinct from 'number' or jsonb_typeof(p->'ctp') is distinct from 'number' or jsonb_typeof(p->'ld') is distinct from 'number' or (p->>'ctp')::integer not between 1 and 18 or (p->>'ld')::integer not between 1 and 18 then raise exception 'Missing course fields'; end if;
     if jsonb_array_length(p->'pars')<>18 or jsonb_array_length(p->'si')<>18 or jsonb_array_length(p->'yd')<>18 or (select sum(value::integer) from jsonb_array_elements_text(p->'pars'))<>(p->>'par')::integer or (select count(distinct value) from jsonb_array_elements_text(p->'si'))<>18 or exists(select 1 from jsonb_array_elements_text(p->'si') where value is null or value::integer not between 1 and 18) or exists(select 1 from jsonb_array_elements_text(p->'pars') where value is null or value::integer not between 3 and 6) or exists(select 1 from jsonb_array_elements_text(p->'yd') where value is null or value::integer not between 40 and 800) or (p->>'slope')::integer not between 55 and 155 or (p->>'rating')::numeric not between 45 and 95 then raise exception 'Invalid course card'; end if;
     if (p->'pars'->>((p->>'ctp')::integer-1))::integer is distinct from 3 or coalesce((p->'pars'->>((p->>'ld')::integer-1))::integer,3)=3 then raise exception 'Invalid contest hole'; end if;
     if jsonb_array_length(p->'groups')<>(case when new.round_no=2 then 4 else 2 end) then raise exception 'Invalid group count'; end if;
     for g in select value from jsonb_array_elements(p->'groups') loop
       if jsonb_array_length(g)<>(case when new.round_no=2 then 2 else 4 end) then raise exception 'Invalid group size'; end if;
     end loop;
     select count(distinct z.value) into seen from jsonb_array_elements(p->'groups') a cross join lateral jsonb_array_elements_text(a.value) z where z.value ~ '^p[1-8]$';
     if seen<>8 then raise exception 'Golfers must be assigned once'; end if;
   elsif new.state='final' and old.state='live' then
     if (select count(*) from public.timbers_scores where round_no=new.round_no)<>(case when new.round_no=2 then 72 else 36 end) then raise exception 'All 18 holes for every group are required'; end if;
     if (select count(*) from public.timbers_bonuses where round_no=new.round_no)<>2 then raise exception 'Record both bonus results (or no winner)'; end if;
     if new.round_no=2 then
       for grp in 0..3 loop
         for x in select value from jsonb_array_elements_text(new.config->'groups'->grp) loop
           if (select count(*) from public.timbers_scores where round_no=2 and group_no=grp and payload->>'driver'=x)<5 then raise exception 'Each partner must contribute at least five drives'; end if;
         end loop;
       end loop;
     end if;
   elsif old.state='setup' and new.state='final' then raise exception 'Start the round first';
   elsif old.state='final' and new.state='live' then update public.timbers_event set playoff=null where id=1 and playoff is not null;
   end if;
 elsif tg_table_name in ('timbers_scores','timbers_bonuses') then
   select * into rr from public.timbers_rounds where round_no=new.round_no for share;
   if rr.state is distinct from 'live' then raise exception 'Round must be live; ask admin to reopen'; end if;
   if tg_table_name='timbers_scores' then
     g=rr.config->'groups'->new.group_no;p=new.payload;
     if new.round_no=2 then
       if jsonb_typeof(p->'gross') is distinct from 'number' or (p->>'gross') !~ '^[0-9]+$' or (p->>'gross')::integer not between 1 and 30 or not coalesce(g ? (p->>'driver'),false) then raise exception 'Valid scramble score and selected drive required'; end if;
     else
       s=p->'strokes'; if jsonb_typeof(s) is distinct from 'object' then raise exception 'Gross scores required'; end if;
       if (select count(*) from jsonb_object_keys(s))<>4 then raise exception 'Four gross scores required'; end if;
       for x in select value from jsonb_array_elements_text(g) loop
         if jsonb_typeof(s->x) is distinct from 'number' or (s->>x) !~ '^[0-9]+$' or (s->>x)::integer not between 1 and 30 then raise exception 'Gross score must be 1 to 30'; end if;
       end loop;
       if new.round_no=1 and new.hole_no<=16 and not coalesce(p->>'partner'='lone' or ((g ? (p->>'partner')) and p->>'partner'<>g->>((new.hole_no-1)%4)),false) then raise exception 'Select a legal Wolf partner or lone Wolf'; end if;
     end if;
   else
     if jsonb_typeof(new.winners) is distinct from 'array' or jsonb_array_length(new.winners)>8 or exists(select 1 from jsonb_array_elements_text(new.winners) where value !~ '^p[1-8]$') or (select count(distinct value) from jsonb_array_elements_text(new.winners))<>jsonb_array_length(new.winners) then raise exception 'Invalid contest winners'; end if;
   end if;
 end if;
 return new;
end $$;
revoke all on function private.timbers_write_guard() from public,anon,authenticated;
create function private.timbers_audit_write() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.timbers_audit(entity,changed_by,old_data,new_data) values(tg_table_name,auth.uid(),case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));return new;end $$;
revoke all on function private.timbers_audit_write() from public,anon,authenticated;
-- Seed before triggers (only provisional setup, never fake scores).
insert into public.timbers_event(id,roster) values(1,'[{"id":"p1","name":"Jason","index":6.6},{"id":"p2","name":"Riley","index":7.7},{"id":"p3","name":"Golfer 3","index":9},{"id":"p4","name":"Golfer 4","index":10},{"id":"p5","name":"Golfer 5","index":11},{"id":"p6","name":"Golfer 6","index":12},{"id":"p7","name":"Zach","index":12.9},{"id":"p8","name":"Golfer 8","index":16}]'::jsonb);
insert into public.timbers_rounds(round_no,config) values(1,'{"course":"The Dream","tee":"Blue","par":72,"rating":71,"slope":128,"pars":[5,4,4,4,3,4,4,3,5,4,5,3,4,4,4,5,3,4],"si":[9,7,5,3,13,11,15,17,1,12,10,16,6,14,4,8,18,2],"yd":[454,369,388,421,162,395,336,177,518,328,506,167,390,327,377,439,181,387],"ctp":12,"ld":9,"groups":[["p1","p3","p5","p8"],["p2","p4","p6","p7"]],"confirmed":false}'::jsonb);
insert into public.timbers_rounds(round_no,config) values(2,'{"course":"Pineview Highlands","tee":"White","par":68,"rating":65.6,"slope":116,"pars":[4,4,5,3,4,4,3,4,4,4,4,4,4,3,4,4,3,4],"si":[7,3,15,11,1,17,9,13,5,8,4,16,12,2,18,10,14,6],"yd":[365,296,433,190,287,262,141,296,425,340,422,306,342,128,281,286,103,298],"ctp":14,"ld":9,"groups":[["p1","p8"],["p2","p7"],["p3","p6"],["p4","p5"]],"confirmed":false}'::jsonb);
insert into public.timbers_rounds(round_no,config) values(3,'{"course":"The Nightmare","tee":"Blue","par":72,"rating":71.8,"slope":135,"pars":[4,3,4,4,3,5,4,5,4,4,5,3,4,3,4,4,4,5],"si":[13,15,5,9,17,3,11,1,7,16,6,18,8,12,4,10,14,2],"yd":[321,184,404,415,175,544,320,603,427,291,453,146,397,193,396,341,364,553],"ctp":12,"ld":8,"groups":[["p1","p4","p6","p7"],["p2","p3","p5","p8"]],"confirmed":false}'::jsonb);
do $$ declare t text; begin
 foreach t in array array['timbers_event','timbers_rounds','timbers_scores','timbers_bonuses'] loop
 execute format('create trigger timbers_guard before insert or update on public.%I for each row execute function private.timbers_write_guard()',t);
 execute format('create trigger timbers_audit after insert or update on public.%I for each row execute function private.timbers_audit_write()',t);
 end loop;
end $$;
