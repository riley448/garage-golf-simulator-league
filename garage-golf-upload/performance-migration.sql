-- Additive: no league rows, users, scores, points, policies or existing values are modified.
-- Apply to the verified Garage Golf database before publishing the new app.
begin;
alter table public.golf_personal_rounds add column if not exists golfkit_course_id text
 check (golfkit_course_id is null or golfkit_course_id ~ '^[A-Za-z0-9_-]{1,80}$');
alter table public.golf_personal_holes add column if not exists sg_states jsonb
 check (sg_states is null or (jsonb_typeof(sg_states)='object' and pg_column_size(sg_states)<12000));
grant update(sg_states) on public.golf_personal_holes to authenticated;
-- Existing table SELECT/INSERT grants and owner/active-round RLS remain in place.
-- Validate newly entered shots, but never require SG for historical or score-only records.
create or replace function private.validate_garage_sg() returns trigger
language plpgsql security invoker set search_path='' as $$
declare s jsonb; r jsonb; d numeric; p numeric; l text;
begin
 r:=new.sg_states;
 if r is null then return new; end if;
 if jsonb_typeof(r) is distinct from 'object' or r->>'version' is distinct from '1'
 or jsonb_typeof(r->'holed') is distinct from 'boolean'
 or jsonb_typeof(r->'starts') is distinct from 'array' then raise exception 'Invalid SG record'; end if;
 if jsonb_array_length(r->'starts')>30 or ((r->>'holed')::boolean and jsonb_array_length(r->'starts')=0)
 then raise exception 'Invalid SG shot count'; end if;
 for s in select value from jsonb_array_elements(r->'starts') loop
  if jsonb_typeof(s) is distinct from 'object' or jsonb_typeof(s->'distance') is distinct from 'number'
  or jsonb_typeof(s->'penalties') is distinct from 'number' or jsonb_typeof(s->'lie') is distinct from 'string'
  then raise exception 'Invalid SG shot'; end if;
  l:=s->>'lie';d:=(s->>'distance')::numeric;p:=(s->>'penalties')::numeric;
  if l not in ('tee','fairway','rough','sand','recovery','green') or d<=0 or d>case when l='green' then 300 else 1000 end
   or p<0 or p>10 or p<>trunc(p) then raise exception 'Invalid SG shot measurement'; end if;
 end loop;
 return new;
end$$;
drop trigger if exists garage_sg_validate on public.golf_personal_holes;
create trigger garage_sg_validate before insert or update of sg_states on public.golf_personal_holes for each row execute function private.validate_garage_sg();
commit;
