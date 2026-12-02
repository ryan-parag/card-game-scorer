-- Renames existing rematch games to the numbered format.
--
-- Rematches used to append another "(Rematch)" every time, producing names like
-- "Hearts (Rematch) (Rematch) (Rematch)". The app now numbers them instead
-- (src/utils/rematchName.ts): "Hearts (Rematch)", "Hearts (Rematch 2)", ...
-- This rewrites the trailing suffixes on existing games the same way, so the
-- example above becomes "Hearts (Rematch 3)". Names with a single "(Rematch)"
-- or already numbered are left as they are.
--
-- updated_at is left alone: game lists and season standings order by it.

with parsed as (
  select
    id,
    rtrim(regexp_replace(name, '(?:\s*\(Rematch(?:\s+\d+)?\))+\s*$', '', 'i')) as base,
    (
      select sum(coalesce(m[1]::int, 1))
      from regexp_matches(
        substring(name from '(?:\s*\([Rr][Ee][Mm][Aa][Tt][Cc][Hh](?:\s+\d+)?\))+\s*$'),
        '\(Rematch(?:\s+(\d+))?\)',
        'gi'
      ) as m
    ) as rematch_count
  from public.games
  where name ~* '\(Rematch(?:\s+\d+)?\)\s*$'
),
renamed as (
  select
    id,
    ltrim(base || case when rematch_count = 1 then ' (Rematch)'
                       else ' (Rematch ' || rematch_count || ')' end) as new_name
  from parsed
)
update public.games g
set name = r.new_name
from renamed r
where g.id = r.id
  and g.name <> r.new_name;
