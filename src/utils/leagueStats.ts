import { Game, Player } from '../types/game';
import type { ScoringSystem } from '../hooks/useScoringSystem';
import type { LeagueMember, LeagueSeason } from '../hooks/useLeagues';
import { computeSeasonStatus } from '../hooks/useLeagues';
import { computeSeasonStandings, rankGamePlayers, standingsKeyForPlayer } from './seasonStandings';

export interface LeagueRecord {
  value: number;
  playerNames: string[];
  // Where the record was set: a game name or a season name.
  context: string;
  // The game it was set in, for records set in a single game.
  gameId?: string;
}

export interface LeagueStats {
  gamesPlayed: number;
  seasonsPlayed: number;
  playerCount: number;
  avgPlayers: number;
  totalRounds: number;
  highestScore: LeagueRecord | null;
  biggestMargin: LeagueRecord | null;
  mostWinsInSeason: LeagueRecord | null;
  topRivalry: LeagueRecord | null;
  bestRound: LeagueRecord | null;
  lowestWinningScore: LeagueRecord | null;
  longestWinStreak: LeagueRecord | null;
  mostGamesPlayed: LeagueRecord | null;
  mostTitles: LeagueRecord | null;
}

function displayNameFor(player: Player, leagueMembers: LeagueMember[]): string {
  const member = leagueMembers.find(m => m.user_id === player.id);
  return member ? (member.profile.display_name ?? member.profile.email.split('@')[0]) : player.name;
}

// Keys (see standingsKeyForPlayer) of each completed season's champion, as
// shown on the season rows: the top entry of that season's standings.
export function computeSeasonChampions(
  completedGames: Game[],
  seasons: LeagueSeason[],
  leagueMembers: LeagueMember[],
  scoringSystemFor: (season: LeagueSeason) => ScoringSystem | null
): Record<string, number> {
  const titles: Record<string, number> = {};
  for (const season of seasons) {
    if (computeSeasonStatus(season.start_date, season.end_date) !== 'completed') continue;
    const seasonGames = completedGames.filter(g => g.season_id === season.id);
    const champion = computeSeasonStandings(seasonGames, leagueMembers, scoringSystemFor(season))[0];
    if (champion) titles[champion.key] = (titles[champion.key] ?? 0) + 1;
  }
  return titles;
}

// seasonTitles is computeSeasonChampions' result, for the most-titles record.
export function computeLeagueStats(
  completedGames: Game[],
  seasons: LeagueSeason[],
  leagueMembers: LeagueMember[],
  seasonTitles: Record<string, number> = {}
): LeagueStats {
  const keyFor = (p: Player) => standingsKeyForPlayer(p.id, p.name, leagueMembers);
  const playerKeys = new Set<string>();
  let highestScore: LeagueRecord | null = null;
  let biggestMargin: LeagueRecord | null = null;
  let bestRound: LeagueRecord | null = null;
  let lowestWinningScore: LeagueRecord | null = null;
  let longestWinStreak: LeagueRecord | null = null;
  const rivalries: Record<string, { names: string[]; count: number }> = {};
  const names: Record<string, string> = {};
  const gamesPlayed: Record<string, number> = {};
  const streaks: Record<string, number> = {};

  const chronological = [...completedGames].sort(
    (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
  );

  for (const game of chronological) {
    const ranks = rankGamePlayers(game);
    for (const { player: p, rank } of ranks) {
      const key = keyFor(p);
      playerKeys.add(key);
      names[key] = displayNameFor(p, leagueMembers);
      gamesPlayed[key] = (gamesPlayed[key] ?? 0) + 1;
      // Streaks run across the games each player plays in; sitting one out doesn't end it.
      streaks[key] = rank === 1 ? (streaks[key] ?? 0) + 1 : 0;
      if (streaks[key] >= 2 && (!longestWinStreak || streaks[key] > longestWinStreak.value)) {
        longestWinStreak = { value: streaks[key], playerNames: [names[key]], context: `ending in ${game.name}`, gameId: game.id };
      }
    }

    // High scores only mean something in games where high scores win.
    if (game.ranking !== 'low-wins') {
      for (const p of game.players) {
        if (!highestScore || p.totalScore > highestScore.value) {
          highestScore = { value: p.totalScore, playerNames: [displayNameFor(p, leagueMembers)], context: game.name, gameId: game.id };
        }
        const top = p.roundScores.length > 0 ? Math.max(...p.roundScores) : null;
        if (top !== null && top > 0 && (!bestRound || top > bestRound.value)) {
          bestRound = { value: top, playerNames: [displayNameFor(p, leagueMembers)], context: game.name, gameId: game.id };
        }
      }
    } else {
      for (const { player: p, rank } of ranks) {
        if (rank === 1 && (!lowestWinningScore || p.totalScore < lowestWinningScore.value)) {
          lowestWinningScore = { value: p.totalScore, playerNames: [displayNameFor(p, leagueMembers)], context: game.name, gameId: game.id };
        }
      }
    }

    // Margin and rivalry need an outright winner and an outright runner-up.
    const winners = ranks.filter(r => r.rank === 1);
    const runnersUp = ranks.filter(r => r.rank === 2);
    if (winners.length !== 1 || runnersUp.length !== 1) continue;
    const [winner, runnerUp] = [winners[0].player, runnersUp[0].player];

    const margin = Math.abs(winner.totalScore - runnerUp.totalScore);
    if (!biggestMargin || margin > biggestMargin.value) {
      biggestMargin = { value: margin, playerNames: [displayNameFor(winner, leagueMembers)], context: game.name, gameId: game.id };
    }

    const pair = [winner, runnerUp].sort((a, b) => keyFor(a).localeCompare(keyFor(b)));
    const pairKey = pair.map(keyFor).join('\u0000');
    rivalries[pairKey] ??= { names: pair.map(p => displayNameFor(p, leagueMembers)), count: 0 };
    rivalries[pairKey].count += 1;
  }

  // A rivalry needs to have happened more than once to be worth calling out.
  const rivalry = Object.values(rivalries).sort((a, b) => b.count - a.count)[0];
  const topRivalry: LeagueRecord | null = rivalry && rivalry.count >= 2
    ? { value: rivalry.count, playerNames: rivalry.names, context: '1st & 2nd finishes' }
    : null;

  let mostWinsInSeason: LeagueRecord | null = null;
  for (const season of seasons) {
    const seasonGames = completedGames.filter(g => g.season_id === season.id);
    for (const entry of computeSeasonStandings(seasonGames, leagueMembers, null)) {
      if (entry.wins > 0 && (!mostWinsInSeason || entry.wins > mostWinsInSeason.value)) {
        mostWinsInSeason = { value: entry.wins, playerNames: [entry.displayName], context: season.name };
      }
    }
  }

  // Ties go to everyone sharing the top count.
  const mostOf = (counts: Record<string, number>, minimum: number, context: string): LeagueRecord | null => {
    const top = Math.max(0, ...Object.values(counts));
    if (top < minimum) return null;
    const keys = Object.keys(counts).filter(k => counts[k] === top);
    return { value: top, playerNames: keys.map(k => names[k] ?? k), context };
  };

  return {
    gamesPlayed: completedGames.length,
    seasonsPlayed: seasons.filter(s => computeSeasonStatus(s.start_date, s.end_date) !== 'upcoming').length,
    playerCount: playerKeys.size,
    avgPlayers: completedGames.length > 0
      ? completedGames.reduce((sum, g) => sum + g.players.length, 0) / completedGames.length
      : 0,
    totalRounds: completedGames.reduce((sum, g) => sum + g.maxRounds, 0),
    highestScore,
    biggestMargin,
    mostWinsInSeason,
    topRivalry,
    bestRound,
    lowestWinningScore,
    longestWinStreak,
    mostGamesPlayed: mostOf(gamesPlayed, 2, 'league games'),
    mostTitles: mostOf(seasonTitles, 1, 'seasons won'),
  };
}
