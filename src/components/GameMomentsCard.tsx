import React, { useMemo } from 'react';
import { ArrowUpRight, Crown, Moon, Repeat2, TrendingDown, Zap } from 'lucide-react';
import { Game } from '../types/game';
import { Panel } from './ui/Panel';
import { useLeagueActivity } from '../hooks/useLeagueActivity';
import { computeGameMoments, GameMoment, winOddsTimeline } from '../utils/gameMoments';
import { moonShots } from '../utils/scoringRules';

const pct = (odds: number) => `${Math.round(odds * 100)}%`;
const afterRound = (round: number) => `after round ${round}`;

function describe(moment: GameMoment): { icon: React.ReactNode; title: string; detail: string } {
  switch (moment.kind) {
    case 'comeback':
      return {
        icon: <ArrowUpRight className="w-5 h-5 text-emerald-500" />,
        title: 'Comeback',
        detail: `${moment.player.name} had a ${pct(moment.odds)} chance of winning ${afterRound(moment.round)}, and won anyway.`,
      };
    case 'collapse':
      return {
        icon: <TrendingDown className="w-5 h-5 text-red-500" />,
        title: 'So close',
        detail: `${moment.player.name} was ${pct(moment.odds)} to win ${afterRound(moment.round)}, but couldn't hold on.`,
      };
    case 'swing':
      return {
        icon: <Zap className="w-5 h-5 text-amber-500" />,
        title: `Round ${moment.round} changed everything`,
        detail: `${moment.player.name}'s odds went from ${pct(moment.from)} to ${pct(moment.to)}.`,
      };
    case 'wire-to-wire':
      return {
        icon: <Crown className="w-5 h-5 text-yellow-500" />,
        title: 'Wire to wire',
        detail: `${moment.player.name} led after every single round.`,
      };
    case 'lead-changes':
      return {
        icon: <Repeat2 className="w-5 h-5 text-blue-500" />,
        title: 'Back and forth',
        detail: `The lead changed hands ${moment.count} times.`,
      };
  }
}

// The story of a finished game: comebacks, collapses and big swings, read off
// the win odds after each round.
export const GameMomentsCard: React.FC<{ game: Game }> = ({ game }) => {
  const leagueHistory = useLeagueActivity(game.league_id, game.name, game.id);
  const moments = useMemo(
    () => computeGameMoments(game, winOddsTimeline(game, leagueHistory)),
    // Only scores and league history change the story.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.id, game.players, game.ranking, game.maxRounds, game.targetScore, leagueHistory]
  );

  const shots = moonShots(game);
  const moonItems = Object.entries(shots).map(([playerId, count]) => ({
    icon: <Moon className="w-5 h-5 text-indigo-500" />,
    title: 'Shot the moon',
    detail: `${game.players.find((p) => p.id === playerId)?.name ?? 'Someone'} shot the moon${count > 1 ? ` ${count} times` : ''}.`,
  }));

  const items = [...moments.map(describe), ...moonItems];
  if (items.length === 0) return null;

  return (
    <Panel padding="none" className="p-6 mb-8">
      <h3 className="text-2xl font-bold text-foreground mb-4">Game Moments</h3>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.title + item.detail} className="flex items-start gap-3 rounded-lg bg-muted px-4 py-3">
            <span className="mt-0.5 shrink-0">{item.icon}</span>
            <div>
              <div className="font-semibold text-foreground">{item.title}</div>
              <div className="text-sm text-muted-foreground">{item.detail}</div>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
