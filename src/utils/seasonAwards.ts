import type { Game, Player } from '../types/game';
import type { LeagueMember } from '../hooks/useLeagues';
import { rankGamePlayers, standingsKeyForPlayer } from './seasonStandings';
import { isComebackWin } from './achievements';

export interface SeasonAward {
  id: string;
  emoji: string;
  title: string;
  // Everyone sharing the award.
  winners: string[];
  detail: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Fun superlatives for a season, from its completed games. Each award goes to
// whoever has the most of something; ties share it. Awards nobody earned
// (e.g. no win streaks) are left out.
export function computeSeasonAwards(completedGames: Game[], leagueMembers: LeagueMember[]): SeasonAward[] {
  const games = [...completedGames].sort(
    (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
  );
  const keyFor = (p: Player) => standingsKeyForPlayer(p.id, p.name, leagueMembers);
  const names: Record<string, string> = {};
  const nameFor = (p: Player) => {
    const member = leagueMembers.find((m) => m.user_id === p.id);
    return member ? (member.profile.display_name ?? member.profile.email.split('@')[0]) : p.name;
  };

  const wins: Record<string, number> = {};
  const played: Record<string, number> = {};
  const lastPlaces: Record<string, number> = {};
  const comebacks: Record<string, number> = {};
  const streak: Record<string, number> = {};
  const bestStreak: Record<string, number> = {};
  let bigRound: { keys: string[]; value: number; game: string } | null = null;
  let closest: { keys: string[]; margin: number; game: string } | null = null;

  for (const game of games) {
    if (game.players.length < 2) continue;
    const ranked = rankGamePlayers(game);
    const lastRank = ranked[ranked.length - 1].rank;

    for (const { player, rank } of ranked) {
      const key = keyFor(player);
      names[key] = nameFor(player);
      played[key] = (played[key] ?? 0) + 1;
      if (rank === 1) {
        wins[key] = (wins[key] ?? 0) + 1;
        streak[key] = (streak[key] ?? 0) + 1;
        bestStreak[key] = Math.max(bestStreak[key] ?? 0, streak[key]);
        if (isComebackWin(game, player)) comebacks[key] = (comebacks[key] ?? 0) + 1;
      } else {
        streak[key] = 0;
      }
      // A game everyone tied has no last place.
      if (rank === lastRank && lastRank > 1) lastPlaces[key] = (lastPlaces[key] ?? 0) + 1;

      if (game.ranking !== 'low-wins' && player.roundScores.length > 0) {
        const top = Math.max(...player.roundScores);
        if (!bigRound || top > bigRound.value) bigRound = { keys: [key], value: top, game: game.name };
        else if (top === bigRound.value && !bigRound.keys.includes(key)) bigRound.keys.push(key);
      }
    }

    // Closest outright win (a shared win has no margin).
    const [first, second] = ranked;
    if (second && second.rank !== 1) {
      const margin = Math.abs(first.player.totalScore - second.player.totalScore);
      const key = keyFor(first.player);
      if (!closest || margin < closest.margin) closest = { keys: [key], margin, game: game.name };
      else if (margin === closest.margin && !closest.keys.includes(key)) closest.keys.push(key);
    }
  }

  const leaders = (counts: Record<string, number>, minimum = 1) => {
    const top = Math.max(0, ...Object.values(counts));
    if (top < minimum) return null;
    return { keys: Object.keys(counts).filter((k) => counts[k] === top), value: top };
  };
  const awards: SeasonAward[] = [];
  const add = (id: string, emoji: string, title: string, keys: string[], detail: string) =>
    awards.push({ id, emoji, title, winners: keys.map((k) => names[k]), detail });

  const mostWins = leaders(wins);
  if (mostWins) add('most-wins', '🥇', 'Most Wins', mostWins.keys, plural(mostWins.value, 'win'));

  const hotStreak = leaders(bestStreak, 2);
  if (hotStreak) add('hot-streak', '🔥', 'Hot Streak', hotStreak.keys, `${hotStreak.value} wins in a row`);

  if (bigRound && bigRound.value > 0) {
    add('big-round', '💪', 'Biggest Round', bigRound.keys, `${bigRound.value} points in one round of ${bigRound.game}`);
  }

  const comebackKid = leaders(comebacks);
  if (comebackKid) {
    add('comeback', '🔄', 'Comeback Kid', comebackKid.keys,
      `${plural(comebackKid.value, 'win')} from last place at the halfway point`);
  }

  if (closest) {
    add('nail-biter', '😬', 'Nail-Biter', closest.keys, `Won ${closest.game} by ${plural(closest.margin, 'point')}`);
  }

  const everPresent = leaders(played, 2);
  if (everPresent) add('ever-present', '🛡️', 'Ever-Present', everPresent.keys, `Played ${plural(everPresent.value, 'game')}`);

  const spoon = leaders(lastPlaces);
  if (spoon) {
    add('wooden-spoon', '🥄', 'Wooden Spoon', spoon.keys,
      `${spoon.value} last-place ${spoon.value === 1 ? 'finish' : 'finishes'}`);
  }

  return awards;
}
