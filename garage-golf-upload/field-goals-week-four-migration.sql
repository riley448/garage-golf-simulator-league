-- The field-goal competition begins in Week 4 and continues as league weeks are added.
-- Existing score rows are not deleted; the constraint is validated against current data.
alter table public.league_field_goals
  add constraint league_field_goals_start_week check (week >= 4);
