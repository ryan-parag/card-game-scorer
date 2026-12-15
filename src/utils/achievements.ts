import type { Game, Player } from '../types/game';
import { resolveRanking, sortPlayersByRanking } from './playerRanking';
import { computeCareerStats } from './playerCareerStats';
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
  unlocked: boolean;
  // Shown for counting achievements that aren't unlocked yet.
  progress?: { current: number; target: number };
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

function isBlowout(result: GameResult): boolean {
  if (result.margin === null || resolveRanking(result.game) !== 'high-wins') return false;
  const runnerUp = result.player.totalScore - result.margin;
  return runnerUp > 0 && result.player.totalScore >= runnerUp * 2;
}

export function computeAchievements(games: Game[], playerId: string, seasonTitles = 0): Achievement[] {
  const results = resultsFor(games, playerId);
  const career = computeCareerStats(games, playerId);
  const distinctGames = new Set(results.map((r) => nameKey(r.game))).size;
  const moonCount = results.reduce((sum, r) => sum + (moonShots(r.game)[playerId] ?? 0), 0);

  const counted = (
    id: string, emoji: string, title: string, description: string, current: number, target: number
  ): Achievement => ({
    id, emoji, title, description,
    unlocked: current >= target,
    progress: { current: Math.min(current, target), target },
  });
  const oneOff = (id: string, emoji: string, title: string, description: string, unlocked: boolean): Achievement => ({
    id, emoji, title, description, unlocked,
  });

  return [
    counted('first-win', '🏅', 'First Win', 'Win a game', career.wins, 1),
    counted('hat-trick', '🎩', 'Hat Trick', 'Win 3 games in a row', career.longestWinStreak, 3),
    counted('unstoppable', '🔥', 'Unstoppable', 'Win 5 games in a row', career.longestWinStreak, 5),
    counted('regular', '🎲', 'Regular', 'Play 10 games', career.gamesPlayed, 10),
    counted('veteran', '🎖️', 'Veteran', 'Play 50 games', career.gamesPlayed, 50),
    counted('centurion', '💯', 'Centurion', 'Play 100 games', career.gamesPlayed, 100),
    counted('variety', '🃏', 'Variety Pack', 'Play 5 different games', distinctGames, 5),
    oneOff('comeback-kid', '🔄', 'Comeback Kid', 'Win a game you were last in at the halfway point', results.some((r) => isComebackWin(r.game, r.player))),
    oneOff('photo-finish', '📸', 'Photo Finish', 'Win by a single point', results.some((r) => r.margin === 1)),
    oneOff('blowout', '💥', 'Blowout', 'Score at least double the runner-up and win', results.some(isBlowout)),
    oneOff('big-table', '👥', 'Table Boss', 'Win a game with 6 or more players', results.some((r) => r.won && r.game.players.length >= 6)),
    oneOff('moonshot', '🌙', 'Moonshot', 'Shoot the moon', moonCount > 0),
    counted('champion', '🏆', 'Champion', 'Win a league season', seasonTitles, 1),
  ];
}
