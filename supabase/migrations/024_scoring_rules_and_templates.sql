-- House scoring rules on games, and saved game templates.

-- ── games.scoring_rules ──────────────────────────────────────────────────────
-- Optional house rules for a game, e.g. {"moonScore": 26, "exactTargetResetTo": 50}
-- (see ScoringRules in src/types/game.ts). The app applies them as each round
-- ends and records the rounds they changed in games.rounds, with the scores as
-- entered and an "adjustments" object keyed by player id.
--
-- Null for games without rules. The app only sends this column for games that
-- have rules, so other games keep saving until this migration is applied.

alter table public.games
  add column if not exists scoring_rules jsonb;

-- Claiming a player renames their id everywhere in the game (migration 017).
-- Rounds can now carry an "adjustments" object keyed by player id, so rename
-- that too.
create or replace function public.rename_player_in_game_state(state jsonb, old_id text, new_id text)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  result jsonb := state;
  round jsonb;
  renamed_rounds jsonb := '[]'::jsonb;
  key text;
begin
  if jsonb_typeof(state->'players') = 'array' then
    result := jsonb_set(result, '{players}', (
      select coalesce(jsonb_agg(
        case when p->>'id' = old_id
          then p || jsonb_build_object('id', new_id, 'claimedFrom', old_id)
          else p
        end
        order by ord
      ), '[]'::jsonb)
      from jsonb_array_elements(state->'players') with ordinality as t(p, ord)
    ));
  end if;

  if jsonb_typeof(state->'rounds') = 'array' then
    for round in select value from jsonb_array_elements(state->'rounds') loop
      foreach key in array array['scores', 'proposedScores', 'adjustments'] loop
        if jsonb_typeof(round->key) = 'object' and round->key ? old_id then
          round := jsonb_set(round, array[key],
            ((round->key) - old_id) || jsonb_build_object(new_id, round->key->old_id));
        end if;
      end loop;
      renamed_rounds := renamed_rounds || jsonb_build_array(round);
    end loop;
    result := jsonb_set(result, '{rounds}', renamed_rounds);
  end if;

  return result;
end;
$$;

-- ── game_templates ───────────────────────────────────────────────────────────
-- A saved game setup to start new games from: name, rounds, ranking, target,
-- scoring rules and players (see GameTemplateConfig in src/utils/gameTemplates.ts).
-- Templates are private to the person who saved them.

create table public.game_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  config     jsonb not null,
  created_at timestamptz not null default now()
);

create index game_templates_user_id_idx on public.game_templates (user_id);

alter table public.game_templates enable row level security;

create policy "Users can view their game templates"
  on public.game_templates for select to authenticated
  using (user_id = auth.uid());

create policy "Users can save game templates"
  on public.game_templates for insert to authenticated
  with check (user_id = auth.uid());

create policy "Users can update their game templates"
  on public.game_templates for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users can delete their game templates"
  on public.game_templates for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.game_templates to authenticated;
