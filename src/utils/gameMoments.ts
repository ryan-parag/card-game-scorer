import type { Game, Player } from '../types/game';
import { computeWinProbabilities, seededRandom } from './winProbability';
import { getWinners, resolveRanking, sortPlayersByRanking } from './playerRanking';

// Each player's win odds after a number of completed rounds (0 = before the
// first round). The last point is the final result.
export interface WinOddsPoint {
  round: number;
  odds: Record<string, number>;
}

export type GameMoment =
  // A winner whose odds dropped this low partway through.
  | { kind: 'comeback'; player: Player; odds: number; round: number }
  // A player who looked all but certain to win, and didn't.
  | { kind: 'collapse'; player: Player; odds: number; round: number }
  // The round that moved someone's odds the most.
  | { kind: 'swing'; player: Player; from: number; to: number; round: number }
  // The winner led on their own after every round.
  | { kind: 'wire-to-wire'; player: Player }
  | { kind: 'lead-changes'; count: number };

const COMEBACK_ODDS = 0.25;
const COLLAPSE_ODDS = 0.75;
const SWING_SIZE = 0.35;

function playedRounds(game: Game): number {
  return Math.max(0, ...game.players.map((p) => p.roundScores.length));
}

// The game as it stood after `rounds` rounds.
function gameAfter(game: Game, rounds: number): Game {
  return {
    ...game,
    status: 'in-progress',
    currentRound: rounds + 1,
    players: game.players.map((p) => {
      const roundScores = p.roundScores.slice(0, rounds);
      return { ...p, roundScores, totalScore: roundScores.reduce((sum, s) => sum + s, 0) };
    }),
  };
}

// Replays a finished game's win odds round by round. Seeded by game and round,
// so the same game always tells the same story.
export function winOddsTimeline(game: Game, leagueHistory?: Record<string, number[]>): WinOddsPoint[] {
  const rounds = playedRounds(game);
  const timeline: WinOddsPoint[] = [];
  for (let r = 0; r < rounds; r++) {
    const results = computeWinProbabilities(
      gameAfter(game, r),
      leagueHistory,
      seededRandom(`${game.id}:${r}`)
    );
    timeline.push({ round: r, odds: Object.fromEntries(results.map((x) => [x.playerId, x.probability])) });
  }

  const winners = getWinners(game.players, resolveRanking(game));
  timeline.push({
    round: rounds,
    odds: Object.fromEntries(game.players.map((p) => [
      p.id,
      winners.some((w) => w.id === p.id) ? 1 / winners.length : 0,
    ])),
  });
  return timeline;
}

// The sole leader after each round, or null when the lead is shared.
function leadersByRound(game: Game): (string | null)[] {
  const ranking = resolveRanking(game);
  const leaders: (string | null)[] = [];
  for (let r = 1; r <= playedRounds(game); r++) {
    const [first, second] = sortPlayersByRanking(gameAfter(game, r).players, ranking);
    leaders.push(first && (!second || first.totalScore !== second.totalScore) ? first.id : null);
  }
  return leaders;
}

export function computeGameMoments(game: Game, timeline: WinOddsPoint[]): GameMoment[] {
  const rounds = playedRounds(game);
  if (game.players.length < 2 || rounds < 2) return [];

  const ranking = resolveRanking(game);
  const winners = getWinners(game.players, ranking);
  const winnerIds = new Set(winners.map((w) => w.id));
  const byId = new Map(game.players.map((p) => [p.id, p]));
  // Mid-game points only: before round 1 and the final result say nothing.
  const midGame = timeline.filter((point) => point.round > 0 && point.round < rounds);
  const moments: GameMoment[] = [];

  let comeback: Extract<GameMoment, { kind: 'comeback' }> | null = null;
  for (const point of midGame) {
    for (const winner of winners) {
      const odds = point.odds[winner.id] ?? 0;
      if (odds < COMEBACK_ODDS && (!comeback || odds < comeback.odds)) {
        comeback = { kind: 'comeback', player: winner, odds, round: point.round };
      }
    }
  }
  if (comeback) moments.push(comeback);

  let collapse: Extract<GameMoment, { kind: 'collapse' }> | null = null;
  for (const point of midGame) {
    for (const [playerId, odds] of Object.entries(point.odds)) {
      if (winnerIds.has(playerId)) continue;
      if (odds >= COLLAPSE_ODDS && (!collapse || odds > collapse.odds)) {
        collapse = { kind: 'collapse', player: byId.get(playerId)!, odds, round: point.round };
      }
    }
  }
  if (collapse) moments.push(collapse);

  let swing: Extract<GameMoment, { kind: 'swing' }> | null = null;
  // The last round is left out: finishing always swings the odds to 0 or 100%.
  for (let i = 1; i < timeline.length - 1; i++) {
    const before = timeline[i - 1];
    const after = timeline[i];
    for (const [playerId, to] of Object.entries(after.odds)) {
      const from = before.odds[playerId] ?? 0;
      if (Math.abs(to - from) >= SWING_SIZE && (!swing || Math.abs(to - from) > Math.abs(swing.to - swing.from))) {
        swing = { kind: 'swing', player: byId.get(playerId)!, from, to, round: after.round };
      }
    }
  }
  if (swing) moments.push(swing);

  const leaders = leadersByRound(game);
  let leadChanges = 0;
  let lastLeader: string | null = null;
  for (const leader of leaders) {
    if (leader === null) continue;
    if (lastLeader !== null && leader !== lastLeader) leadChanges++;
    lastLeader = leader;
  }
  if (winners.length === 1 && rounds >= 3 && leaders.every((id) => id === winners[0].id)) {
    moments.push({ kind: 'wire-to-wire', player: winners[0] });
  } else if (leadChanges >= 3) {
    moments.push({ kind: 'lead-changes', count: leadChanges });
  }

  return moments;
}
