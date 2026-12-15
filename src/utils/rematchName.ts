// Trailing rematch suffixes: "(Rematch)" or "(Rematch 3)", possibly repeated
// (older rematches appended a new "(Rematch)" every time).
const REMATCH_SUFFIXES = /(?:\s*\(Rematch(?:\s+(\d+))?\))+\s*$/i;
const REMATCH_SUFFIX = /\(Rematch(?:\s+(\d+))?\)/gi;

// "Hearts (Rematch 3)" → "Hearts".
export function baseGameName(name: string): string {
  const match = name.match(REMATCH_SUFFIXES);
  return match ? name.slice(0, match.index).trimEnd() || name : name;
}

// "Hearts" → "Hearts (Rematch)" → "Hearts (Rematch 2)" → "Hearts (Rematch 3)"
export function rematchName(name: string): string {
  const match = name.match(REMATCH_SUFFIXES);
  if (!match) return `${name} (Rematch)`;

  const base = name.slice(0, match.index).trimEnd();
  let previous = 0;
  for (const [, n] of match[0].matchAll(REMATCH_SUFFIX)) {
    previous += n ? Number(n) : 1;
  }
  return `${base} (Rematch ${previous + 1})`;
}
