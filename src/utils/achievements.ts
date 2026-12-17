import type { Game, Player } from '../types/game';
import { resolveRanking, sortPlayersByRanking } from './playerRanking';
import { nameKey } from './leaderboard';
import { moonShots } from './scoringRules';

// ── Personal records ─────────────────────────────────────────────────────────

export interface PlayerRecord {
  id: 'best-game' | 'best-round' | 'biggest-win' | 'biggest-table' | 'lowest-win';
  label: string;
  value: number;
  game: Game;
}

interface GameResult {
  game: Game;
  player: Player;
  won: boolean;
  // Points between this player and the runner-up, when they won outright.
  margin: number | null;
}

// Wins are dense rank 1 (ties share the win), matching career stats.
function resultsFor(games: Game[], playerId: string): GameResult[] {
  const results: GameResult[] = [];
  for (const game of games) {
    const player = game.players.find((p) => p.id === playerId);
    if (!player) continue;
    const [first, second] = sortPlayersByRanking(game.players, resolveRanking(game));
    if (!first) continue;
    const won = first.totalScore === player.totalScore;
    const soleWinner = won && (!second || second.totalScore !== player.totalScore);
    results.push({
      game,
      player,
      won,
      margin: soleWinner && second ? Math.abs(player.totalScore - second.totalScore) : null,
    });
  }
  return results;
}

function best<T>(items: T[], value: (item: T) => number | null): { item: T; value: number } | null {
  let top: { item: T; value: number } | null = null;
  for (const item of items) {
    const v = value(item);
    if (v !== null && (!top || v > top.value)) top = { item, value: v };
  }
  return top;
}

// A player's bests across their completed games. Score records only count
// highest-score-wins games, where a big number is something to brag about.
export function computePlayerRecords(games: Game[], playerId: string): PlayerRecord[] {
  const results = resultsFor(games, playerId);
  const highWins = results.filter((r) => resolveRanking(r.game) === 'high-wins');
  const records: PlayerRecord[] = [];

  const bestGame = best(highWins, (r) => r.player.totalScore);
  if (bestGame) records.push({ id: 'best-game', label: 'Best game', value: bestGame.value, game: bestGame.item.game });

  const bestRound = best(highWins, (r) => (r.player.roundScores.length > 0 ? Math.max(...r.player.roundScores) : null));
  if (bestRound) records.push({ id: 'best-round', label: 'Best round', value: bestRound.value, game: bestRound.item.game });

  const biggestWin = best(results, (r) => (r.margin && r.margin > 0 ? r.margin : null));
  if (biggestWin) records.push({ id: 'biggest-win', label: 'Biggest win', value: biggestWin.value, game: biggestWin.item.game });

  const biggestTable = best(results, (r) => (r.won ? r.game.players.length : null));
  if (biggestTable) records.push({ id: 'biggest-table', label: 'Biggest table won', value: biggestTable.value, game: biggestTable.item.game });

  const lowestWin = best(
    results.filter((r) => r.won && resolveRanking(r.game) === 'low-wins'),
    (r) => -r.player.totalScore
  );
  if (lowestWin) records.push({ id: 'lowest-win', label: 'Lowest winning score', value: -lowestWin.value, game: lowestWin.item.game });

  return records;
}

// ── Achievements ─────────────────────────────────────────────────────────────

export interface Achievement {
  id: string;
  emoji: string;
  title: string;
  description: string;
  // Longer, plain-language explanation for the hover/tap popover.
  explanation: string;
  unlocked: boolean;
  // Shown for counting achievements that aren't unlocked yet.
  progress?: { current: number; target: number };
  // The game where it was first earned, for achievements earned in a game.
  unlockedIn?: { gameId: string; gameName: string; date: string };
}

// Last place (alone or tied) at the halfway point of a game they went on to win.
export function isComebackWin(game: Game, player: Player): boolean {
  const [first] = sortPlayersByRanking(game.players, resolveRanking(game));
  const won = !!first && first.totalScore === player.totalScore;
  const rounds = player.roundScores.length;
  if (!won || rounds < 2 || game.players.length < 2) return false;
  const half = Math.floor(rounds / 2);
  const totalAt = (p: Player) => p.roundScores.slice(0, half).reduce((sum, s) => sum + s, 0);
  const totals = game.players.map(totalAt);
  const mine = totalAt(player);
  const worst = resolveRanking(game) === 'low-wins' ? Math.max(...totals) : Math.min(...totals);
  // Everyone level at halfway isn't a comeback.
  return mine === worst && totals.some((t) => t !== worst);
}

function playedRounds(game: Game): number {
  return Math.max(0, ...game.players.map((p) => p.roundScores.length));
}

// Whether the player was in first, alone or tied, after the first `rounds` rounds.
function leadsAfter(game: Game, player: Player, rounds: number): boolean {
  const totalAt = (p: Player) => p.roundScores.slice(0, rounds).reduce((sum, s) => sum + s, 0);
  const totals = game.players.map(totalAt);
  const best = resolveRanking(game) === 'low-wins' ? Math.min(...totals) : Math.max(...totals);
  return totalAt(player) === best;
}

// Trailing going into the final round, and won.
function isBuzzerBeater(result: GameResult): boolean {
  const rounds = playedRounds(result.game);
  return result.won && rounds >= 2 && result.game.players.length >= 2
    && !leadsAfter(result.game, result.player, rounds - 1);
}

// In first (alone or tied) after every round of a win.
function isNeverBehind(result: GameResult): boolean {
  const rounds = playedRounds(result.game);
  if (!result.won || rounds < 3 || result.game.players.length < 2) return false;
  for (let r = 1; r <= rounds; r++) {
    if (!leadsAfter(result.game, result.player, r)) return false;
  }
  return true;
}

// Whether any two won seasons are consecutive in their league, ordered by
// start date. leagueSeasons should hold every season of those leagues, so a
// season someone else won in between breaks the run.
export function hasBackToBackTitles(
  wonSeasonIds: string[],
  leagueSeasons: { id: string; league_id: string; start_date: string }[]
): boolean {
  const won = new Set(wonSeasonIds);
  const byLeague: Record<string, { id: string; start_date: string }[]> = {};
  for (const season of leagueSeasons) (byLeague[season.league_id] ??= []).push(season);
  return Object.values(byLeague).some((seasons) => {
    const ordered = [...seasons].sort((a, b) => a.start_date.localeCompare(b.start_date));
    return ordered.some((s, i) => i > 0 && won.has(s.id) && won.has(ordered[i - 1].id));
  });
}

function isBlowout(result: GameResult): boolean {
  if (result.margin === null || resolveRanking(result.game) !== 'high-wins') return false;
  const runnerUp = result.player.totalScore - result.margin;
  return runnerUp > 0 && result.player.totalScore >= runnerUp * 2;
}

const EXPLANATIONS: Record<string, string> = {
  'first-win':
    'Finish first in any completed game. Sharing first place in a tie counts too.',
  'hat-trick':
    'Win three games in a row, in the order you played them. Any game counts, so a Rummy win followed by two Hearts wins does it.',
  'unstoppable':
    'Win five games in a row, in the order you played them. Finishing anywhere but first resets the streak.',
  'regular':
    'Complete 10 games. Only finished games count, not ones still in progress.',
  'veteran':
    'Complete 50 games. Only finished games count, not ones still in progress.',
  'centurion':
    'Complete 100 games. Only finished games count, not ones still in progress.',
  'variety':
    "Play 5 different games, going by the game's name. Rematches of the same game only count once.",
  'comeback-kid':
    'Halfway through a game, have the worst score at the table (or be tied for it), then go on to win.',
  'photo-finish':
    'Win a game by exactly one point over whoever came second.',
  'blowout':
    "In a highest-score-wins game, finish first with at least double the runner-up's score.",
  'big-table':
    'Win a game that had six or more players.',
  'moonshot':
    'A house rule for lowest-score-wins games like Hearts. Points are normally bad, but if you take every point in a round (all 26 in Hearts), you score 0 and everyone else gets the points instead. Turn on "Shoot the moon" under Scoring Rules when you set up the game.',
  'buzzer-beater':
    "Be behind going into a game's final round, then finish first. Sharing first place in a tie counts too.",
  'never-behind':
    'Win a game of three or more rounds while in first place (or tied for it) after every single round.',
  'rivalry':
    'Play 10 finished games against the same person. It has to be the same player each time: someone with an account, or a typed-in player carried over by rematches or templates.',
  'scorekeeper':
    "Keep score for 25 finished games while signed in. Games count whether or not you played in them.",
  'dynasty':
    'Win two seasons in a row in the same league, with no other season of that league in between.',
  'champion':
    "Finish first in a league season's final standings.",
};

// Facts about a player that their own games don't show.
export interface AchievementExtras {
  seasonTitles?: number;
  backToBackTitles?: boolean;
  // Completed games they kept score for, played in or not.
  gamesScorekept?: number;
}

// A running value over a player's games in order: its best value so far, and
// the first game where it reached a target.
function track(results: GameResult[], step: (result: GameResult) => number) {
  const values = results.map(step);
  return {
    current: Math.max(0, ...values),
    reachedIn: (target: number) => results[values.findIndex((v) => v >= target)]?.game,
  };
}

export function computeAchievements(games: Game[], playerId: string, extras: AchievementExtras = {}): Achievement[] {
  const { seasonTitles = 0, backToBackTitles = false, gamesScorekept = 0 } = extras;
  // Oldest first, so the game an achievement links to is where it was first earned.
  const results = resultsFor(games, playerId).sort(
    (a, b) => new Date(a.game.updatedAt).getTime() - new Date(b.game.updatedAt).getTime()
  );

  let wins = 0;
  const winCount = track(results, (r) => (wins += r.won ? 1 : 0));
  let streak = 0;
  const winStreak = track(results, (r) => (streak = r.won ? streak + 1 : 0));
  let played = 0;
  const gamesPlayed = track(results, () => ++played);
  const seen = new Set<string>();
  const distinctGames = track(results, (r) => seen.add(nameKey(r.game)).size);
  const opponents: Record<string, number> = {};
  const rivalry = track(results, (r) => Math.max(0, ...r.game.players
    .filter((o) => o.id !== r.player.id)
    .map((o) => (opponents[o.id] = (opponents[o.id] ?? 0) + 1))));

  const linkTo = (game: Game | undefined): Achievement['unlockedIn'] =>
    game ? { gameId: game.id, gameName: game.name, date: game.updatedAt } : undefined;

  const counted = (
    id: string, emoji: string, title: string, description: string,
    counter: ReturnType<typeof track>, target: number
  ): Achievement => ({
    id, emoji, title, description, explanation: EXPLANATIONS[id],
    unlocked: counter.current >= target,
    progress: { current: Math.min(counter.current, target), target },
    unlockedIn: linkTo(counter.reachedIn(target)),
  });
  const oneOff = (
    id: string, emoji: string, title: string, description: string, earned: (r: GameResult) => boolean
  ): Achievement => {
    const first = results.find(earned);
    return { id, emoji, title, description, explanation: EXPLANATIONS[id], unlocked: !!first, unlockedIn: linkTo(first?.game) };
  };
  // Earned outside any one game (seasons, scorekeeping), so nothing to link.
  const external = (
    id: string, emoji: string, title: string, description: string, current: number, target: number
  ): Achievement => ({
    id, emoji, title, description, explanation: EXPLANATIONS[id],
    unlocked: current >= target,
    ...(target > 1 ? { progress: { current: Math.min(current, target), target } } : {}),
  });

  return [
    counted('first-win', '🏅', 'First Win', 'Win a game', winCount, 1),
    counted('hat-trick', '🎩', 'Hat Trick', 'Win 3 games in a row', winStreak, 3),
    counted('unstoppable', '🔥', 'Unstoppable', 'Win 5 games in a row', winStreak, 5),
    counted('regular', '🎲', 'Regular', 'Play 10 games', gamesPlayed, 10),
    counted('veteran', '🎖️', 'Veteran', 'Play 50 games', gamesPlayed, 50),
    counted('centurion', '💯', 'Centurion', 'Play 100 games', gamesPlayed, 100),
    counted('variety', '🃏', 'Variety Pack', 'Play 5 different games', distinctGames, 5),
    oneOff('buzzer-beater', '⏱️', 'Buzzer Beater', 'Win from behind in the final round', isBuzzerBeater),
    oneOff('never-behind', '🏇', 'Never Behind', 'Lead after every round of a win', isNeverBehind),
    counted('rivalry', '⚔️', 'Rivalry', 'Play 10 games against the same person', rivalry, 10),
    external('scorekeeper', '📋', 'Scorekeeper', 'Keep score for 25 games', gamesScorekept, 25),
    oneOff('comeback-kid', '🔄', 'Comeback Kid', 'Win a game you were last in at the halfway point', (r) => isComebackWin(r.game, r.player)),
    oneOff('photo-finish', '📸', 'Photo Finish', 'Win by a single point', (r) => r.margin === 1),
    oneOff('blowout', '💥', 'Blowout', 'Score at least double the runner-up and win', isBlowout),
    oneOff('big-table', '👥', 'Table Boss', 'Win a game with 6 or more players', (r) => r.won && r.game.players.length >= 6),
    oneOff('moonshot', '🌙', 'Moonshot', 'Shoot the moon', (r) => (moonShots(r.game)[playerId] ?? 0) > 0),
    external('champion', '🏆', 'Champion', 'Win a league season', seasonTitles, 1),
    external('dynasty', '👑', 'Dynasty', 'Win back-to-back seasons in a league', backToBackTitles ? 1 : 0, 1),
  ];
}
