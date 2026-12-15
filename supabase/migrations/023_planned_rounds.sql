-- Remembers how many rounds a game was set up with.
--
-- When a game has a target score and nobody has reached it by the last round,
-- the app adds an extra round (max_rounds + 1). A rematch used to copy the
-- extended max_rounds, so it started with more rounds than the original. The
-- app now records the original count here the first time a round is added and
-- starts rematches from it (src/hooks/useGame.ts, src/pages/GamePage.tsx).
--
-- Null for games that were never extended. The app only sends this column for
-- games that have been, so saves keep working until this migration is applied.

alter table public.games
  add column if not exists planned_rounds integer
    check (planned_rounds is null or planned_rounds >= 1);
