import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Home, Repeat, BadgePlus, CircleSlash2, CheckCircle2, Hash, UsersRound, LandPlot, Medal, ArrowUp, ArrowDown, Minus, Copy, Check, Maximize2, ShieldHalf, CalendarDays, ClipboardCheck, Trash2, Pencil, BookmarkPlus, User, Info, Loader, Share2, Crown } from 'lucide-react';
import { Game, Player } from '../types/game';
import { ScoringSystem } from '../hooks/useScoringSystem';
import { SeasonRankChange } from '../utils/seasonStandings';
import { resolveRanking, sortPlayersByRanking, rankPlayers, getWinners, leaderboardHighTotal, leaderboardLowTotal } from '../utils/playerRanking';
import { useWindowSize } from 'react-use'
import Confetti from 'react-confetti'
import { motion, AnimatePresence } from 'motion/react';
import { formatDate, timeAgo } from '../utils/formatGameDate';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card';
import { ScoreProgressChart } from './ScoreProgressChart';
import { Button } from './ui/button';
import { Panel } from './ui/Panel';
import { Modal } from './ui/Modal';
import DelayedNumber from './ui/DelayedNumber';
import { Tag } from './ui/tag';
import { Tooltip, TooltipProvider } from '../components/ui/tooltip';
import { FixedActionBar, FixedActionButton } from './ui/FixedActionBar';
import { SyncStatusBadge } from './ui/SyncStatusBadge';
import { ShareCardButton } from './ShareCardButton';
import { GameMomentsCard } from './GameMomentsCard';

interface GameSummaryProps {
  game: Game;
  onNewGame: () => void;
  onHome: () => void;
  onPlayAgainWithSamePlayers?: () => void;
  isRestarting?: boolean;
  restartError?: string | null;
  onDeleteGame?: () => void;
  onEditGame?: () => void;
  onSaveTemplate?: () => void;
  isDark: boolean;
  profileIds?: Set<string>;
  activeSystem?: ScoringSystem | null;
  leagueName?: string | null;
  seasonName?: string | null;
  scoreKeeperName?: string | null;
  seasonRankChanges?: Record<string, SeasonRankChange>;
  // Typed-in players the viewer could claim as themselves.
  claimablePlayerIds?: Set<string>;
  onClaimPlayer?: (player: Player) => void;
  // League members can share the season standings card.
  canShareSeason?: boolean;
}

function SeasonRankBadge({ change }: { change: SeasonRankChange }) {
  if (change.direction === 'new') {
    return (
      <Tooltip content="New player in the season standings" side="top">
        <Tag size={"sm"} color={"info"}>
          New
        </Tag>
      </Tooltip>
    );
  }
  if (change.direction === 'same') {
    return (
      <Tooltip content="No change in season standings" side="top">
        <Tag size={"sm"} leadingIcon={<Minus className="w-3 h-3" />} title="No change in season standings"/>
      </Tooltip>
    );
  }
  const isUp = change.direction === 'up';
  return (
    <Tooltip content={`${isUp ? 'Up' : 'Down'} ${change.delta} ${change.delta === 1 ? 'spot' : 'spots'} in the season standings`} side="top">
      <Tag
        size={"sm"}
        color={isUp ? 'success' : 'error'}
        title={`${isUp ? 'Up' : 'Down'} ${change.delta} ${change.delta === 1 ? 'spot' : 'spots'} in the season standings`}
        leadingIcon={isUp ? <ArrowUp /> : <ArrowDown />}
      >
        {change.delta}
      </Tag>
    </Tooltip>
  );
}

function longestConsecutiveZeroRounds(scores: number[], playedRounds: number): number {
  let best = 0;
  let current = 0;
  for (let i = 0; i < playedRounds; i++) {
    const s = scores[i];
    if (s === 0) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return best;
}

function hasNoZeroScoreRounds(scores: number[], playedRounds: number): boolean {
  if (playedRounds <= 0) return false;
  for (let i = 0; i < playedRounds; i++) {
    const s = scores[i];
    if (s === undefined || s === null || s === 0) return false;
  }
  return true;
}

const GameStat = ({ label, value, icon }: { label: string; value: number; icon?: React.ReactNode }) => {
  return(
    <div className={`flex flex-row justify-center items-center rounded-lg px-1 py-2 gap-0 bg-black/5 dark:bg-white/5 text-foreground`}>
      <div className="opacity-50 mr-1.5">
        {
          icon && icon
        }
      </div>
      <div className="text-sm font-bold mr-1">
        <DelayedNumber value={value} />
      </div>
      <div className="text-sm">
        {label}
      </div>
    </div>
  )
}

export const GameSummary: React.FC<GameSummaryProps> = ({
  game,
  onNewGame,
  onHome,
  onPlayAgainWithSamePlayers,
  isRestarting = false,
  restartError = null,
  onDeleteGame,
  onEditGame,
  onSaveTemplate,
  isDark: _isDark,
  profileIds,
  activeSystem,
  leagueName,
  seasonName,
  scoreKeeperName,
  seasonRankChanges,
  claimablePlayerIds,
  onClaimPlayer,
  canShareSeason = false,
}) => {
  void _isDark;
  const ranking = resolveRanking(game);
  const sortedPlayers = sortPlayersByRanking(game.players, ranking);
  // Players this game lifted into first place in the season — a moment worth sharing.
  const newLeaders = game.players.filter(p => {
    const change = seasonRankChanges?.[p.id];
    return change?.rank === 1 && change.direction === 'up';
  });
  const rankedPlayers = rankPlayers(game.players, ranking);
  const rankByPlayerId: Record<string, { rank: number; tied: boolean }> = {};
  rankedPlayers.forEach(({ player, rank, tied }) => {
    rankByPlayerId[player.id] = { rank, tied };
  });
  const winners = getWinners(game.players, ranking);
  const isTiedForWin = winners.length > 1;

  const champPtsMap: Record<string, number> = {};
  if (activeSystem) {
    sortedPlayers.forEach((player) => {
      const rank = rankByPlayerId[player.id]?.rank ?? 1;
      const pts = activeSystem.rules.find(r => r.rank === rank)?.points ?? 0;
      champPtsMap[player.id] = pts;
    });
  }
  const recordedRounds = game.rounds.filter((round) => round.completed).length || game.rounds.length;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const roundsFromPlayerScores = game.players.reduce(
    (maxRounds, player) => Math.max(maxRounds, player.roundScores.length),
    0
  );
  const totalRounds = Math.max(
    recordedRounds,
    roundsFromPlayerScores,
    game.status === 'completed' ? game.currentRound : 0
  );
  const averageScore = game.players.length > 0
    ? Math.round(game.players.reduce((sum, p) => sum + p.totalScore, 0) / game.players.length)
    : 0;
  const leaderTotal =
    game.players.length > 0
      ? ranking === 'low-wins'
        ? leaderboardLowTotal(game.players)
        : leaderboardHighTotal(game.players)
      : 0;
  const leaderTotalLabel = ranking === 'low-wins' ? 'Lowest score' : 'Highest score';

  const getAveragePerRound = (totalScore: number) => {
    if (totalRounds <= 0) return 0;
    return Math.round(totalScore / totalRounds);
  };

  const zeroStreaks = game.players.map((player) => ({
    player,
    streak: longestConsecutiveZeroRounds(player.roundScores, totalRounds)
  }));
  const maxZeroStreak = zeroStreaks.length > 0
    ? Math.max(0, ...zeroStreaks.map(({ streak }) => streak))
    : 0;
  const playersWithLongestZeroStreak = maxZeroStreak > 0
    ? zeroStreaks.filter(({ streak }) => streak === maxZeroStreak).map(({ player }) => player)
    : [];

  const playersWithNoZeroRounds = game.players.filter((player) =>
    hasNoZeroScoreRounds(player.roundScores, totalRounds)
  );

  const [isVisible, setIsVisible] = useState(true);
  const [copySuccess, setCopySuccess] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);
  const { width, height } = useWindowSize()

  const ref = useRef(null)

  setTimeout(() => {
    setIsVisible(false);
  }, 3000);

  const generateRankingsTable = () => {
    const gameDate = formatDate(game.updatedAt, 'MMM d, yyyy');
    const header = `${game.name} • ${gameDate} • ${game.maxRounds} Rounds`;
    const rankings = sortedPlayers
      .map((player) => {
        const { rank } = rankByPlayerId[player.id] ?? { rank: 1 };
        const emoji = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '';
        const emojiPart = emoji ? ` ${emoji}` : '';
        return `${rank}. ${player.name}${emojiPart}, ${player.totalScore}pts`;
      })
      .join('\n');
    const gameUrl = `${window.location.origin}/game/${game.id}`;
    return `${header}\n\n${rankings}\n\n${gameUrl}`;
  };

  const handleCopyRankings = async () => {
    try {
      const table = generateRankingsTable();
      await navigator.clipboard.writeText(table);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy rankings:', err);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/share/game/${game.id}`;
    const shareTitle = isTiedForWin
      ? `${winners.map((w) => w.name).join(' & ')} tied in ${game.name}!`
      : `${winners[0].name} won ${game.name} with ${winners[0].totalScore} pts!`;

    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, url: shareUrl });
      } catch (err) {
        if ((err as DOMException)?.name !== 'AbortError') {
          console.error('Failed to share:', err);
        }
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareSuccess(true);
      setTimeout(() => setShareSuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy share link:', err);
    }
  };

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-gradient-to-br from-background to-secondary py-12 px-4">
        <Confetti width={width} height={height} initialVelocityY={100} gravity={.2} recycle={isVisible} />
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <AnimatePresence>
              <motion.div
                initial={{ opacity: 0, y: 32, rotate: 0 }}
                animate={{ opacity: 1, y: 0, rotate: -12 }}
                exit={{ opacity: 0, y: 32, rotate: 0 }}
                transition={{ duration: 0.24, delay: 0.1, type: "spring", stiffness: 150 }}
                className="mx-auto flex items-center justify-center w-16 lg:w-24 h-16 lg:h-24 bg-gradient-to-b from-yellow-400 to-yellow-700 rounded-2xl lg:rounded-3xl mb-6 shadow-2xl shadow-yellow-500/50 overflow-hidden border border-yellow-500 dark:border-yellow-800 transform relative"
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: .3 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, delay: 0.6, type: "spring", stiffness: 145 }}
                  className="absolute top-0 left-0 right-0 bottom-0 bg-gradient-to-b from-transparent to-white"
                />
                <Trophy className="w-8 lg:w-12 h-8 lg:h-12 text-white" />
              </motion.div>
            </AnimatePresence>
            <h1 className="text-4xl text-foreground mb-2">
              Game Complete!
            </h1>
            <p className="text-xl text-muted-foreground">
              {game.name} • <DelayedNumber value={game.maxRounds} delay={300} /> Rounds
            </p>
            <Tag trailingIcon={ranking === 'low-wins' ? <ArrowDown/> : <ArrowUp />} title={ranking === 'low-wins' ? `Lowest total wins` : `Highest total wins`}>
              {ranking === 'low-wins' ? `Lowest total wins` : `Highest total wins`}
            </Tag>
            <div className="flex flex-col items-center gap-y-2 pt-1 mt-1">
              <div className="h-px w-full max-w-[32px] border-t border-border"/>
              <small className="text-xs md:text-sm text-muted-foreground">
                Completed {timeAgo(game.updatedAt)}
              </small>
              <SyncStatusBadge gameId={game.id} />
              {(leagueName || seasonName || activeSystem || scoreKeeperName) && (
                <div className="flex flex-col items-start justify-center gap-1.5 mt-0.5 rounded-xl p-3 border border-border bg-card shadow-inner w-full max-w-sm">
                  {leagueName && (
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs text-muted-foreground">League</span>
                      <Link
                        to={`/leagues/${game.league_id}`}
                      >
                        <Tag leadingIcon={<ShieldHalf />} color="secondary" type="link" title="Score Keeper is the person who entered the scores for this game">
                          {leagueName}
                        </Tag>
                      </Link>
                    </div>
                  )}
                  {seasonName && (
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs text-muted-foreground">Season</span>
                      <Link
                        to={`/leagues/${game.league_id}/seasons/${game.season_id}`}
                      >
                        <Tag leadingIcon={<CalendarDays />} color="secondary" type="link" title="Score Keeper is the person who entered the scores for this game">
                          {seasonName}
                        </Tag>
                      </Link>
                    </div>
                  )}
                  {scoreKeeperName && (
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs text-muted-foreground">Score Keeper</span>
                      <Tag leadingIcon={<User />} color="secondary" title="Score Keeper is the person who entered the scores for this game">
                        {scoreKeeperName}
                      </Tag>
                    </div>
                  )}
                  {activeSystem && (
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs text-muted-foreground">Scoring</span>
                      <HoverCard openDelay={200} closeDelay={100}>
                        <HoverCardTrigger asChild>
                          <div className="relative top-1.5">
                            <Tag leadingIcon={<ClipboardCheck />} trailingIcon={<Info/>} color="secondary" type="link" title="Scoring system used for this game">
                              {activeSystem.name}
                            </Tag>
                          </div>
                        </HoverCardTrigger>
                        <HoverCardContent side="top" align="end" className="text-left user-select-none">
                          <p className="text-xs font-semibold text-foreground mb-2">
                            {activeSystem.name}
                          </p>
                          {activeSystem.description && (
                            <p className="text-xs text-muted-foreground mb-2">
                              {activeSystem.description}
                            </p>
                          )}
                          <div className="flex flex-col gap-0 border border-border rounded-md">
                            <div className="grid grid-cols-2 gap-x-2 text-xs font-medium text-muted-foreground border-b border-border">
                              <span className="py-1 px-2">Finish</span>
                              <span className="text-right py-1 px-2">Points</span>
                            </div>
                            {activeSystem.rules.map((rule, i) => (
                              <div key={rule.id} className={`grid grid-cols-2 gap-x-2 text-xs ${i !== activeSystem.rules.length - 1 && 'border-b border-border'} ${i % 2 === 0 && 'bg-muted'}`}>
                                <span className="text-foreground py-0.5 px-2">
                                  {rule.rank === 1 ? '1st' : rule.rank === 2 ? '2nd' : rule.rank === 3 ? '3rd' : `${rule.rank}th`}
                                </span>
                                <span className="text-right font-medium tabular-nums text-foreground py-0.5 px-2">
                                  {rule.points}
                                </span>
                              </div>
                            ))}
                          </div>
                        </HoverCardContent>
                      </HoverCard>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {newLeaders.length > 0 && seasonName && game.season_id && (
            <div className="flex items-center justify-between flex-wrap gap-3 mb-6 px-4 py-3 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30">
              <div className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                <Crown className="w-4 h-4 shrink-0" />
                <span>
                  {newLeaders.length > 1
                    ? `${newLeaders.map(p => p.name).join(' & ')} moved into a tie for 1st in ${seasonName}!`
                    : `${newLeaders[0].name} took the lead in ${seasonName}!`}
                </span>
              </div>
              {canShareSeason && (
                <ShareCardButton
                  request={{ kind: 'season', id: game.season_id }}
                  title={`New leader in ${seasonName}`}
                  label="Share standings"
                />
              )}
            </div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 32 }}
            transition={{ duration: 0.24, delay: 0.4, type: "spring", stiffness: 150 }}
            className="bg-gradient-to-b dark:from-muted dark:to-yellow-900/50 from-background to-yellow-500/30 rounded-2xl px-8 py-12 mb-8 text-center shadow-xl border border-border"
          >
            <h2 className="text-3xl font-bold mb-2">
              {isTiedForWin
                ? `🤝 ${winners.map((w) => w.name).join(' & ')} Tied! 🤝`
                : `🎉 ${winners[0].name} Wins! 🎉`}
            </h2>
            <div className="flex items-center justify-center gap-4 flex-wrap">
              {winners.map((winner, i) => (
                <div key={winner.id} className="flex items-center gap-2">
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white text-lg font-bold shadow-lg border-4 border-white"
                    style={{ backgroundColor: winner.color }}
                  >
                    <PlayerAvatar player={winner} index={i} avatarStyle={game.avatarStyle} />
                  </div>
                  {isTiedForWin && (
                    <div className="text-left text-sm font-semibold text-foreground">
                      {winner.name}
                    </div>
                  )}
                </div>
              ))}
              <div className="text-left">
                <div className="text-xl font-bold ">
                <DelayedNumber value={winners[0].totalScore} delay={500} /> Points
                </div>
                <div className="text-yellow-700 dark:text-yellow-300">
                  Final Score
                </div>
              </div>
            </div>
          </motion.div>

          <Panel padding="none" className="p-6 mb-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-2xl font-bold text-foreground">
                Final Rankings
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleShare}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted hover:bg-muted/80 transition-colors text-sm font-medium text-foreground"
                  title="Share results"
                >
                  {shareSuccess ? (
                    <>
                      <Check className="w-4 h-4" />
                      Link copied!
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      Share
                    </>
                  )}
                </button>
                <button
                  onClick={handleCopyRankings}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted hover:bg-muted/80 transition-colors text-sm font-medium text-foreground"
                  title="Copy rankings to clipboard"
                >
                  {copySuccess ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="space-y-4">
              {sortedPlayers.map((player, index) => {
                const { rank, tied } = rankByPlayerId[player.id] ?? { rank: index + 1, tied: false };
                return (
                <motion.div
                  key={player.id}
                  className={`flex flex-col md:flex-row items-start md:items-center gap-2 md:gap-4 p-4 rounded-xl transition-all duration-200 ${
                    rank === 1
                      ? 'bg-gradient-to-b from-yellow-50 to-yellow-100 dark:from-yellow-800/20 dark:to-yellow-900/40 border-2 border-yellow-500/20 dark:border-yellow-500/10'
                      : rank === 2
                      ? 'bg-gradient-to-b from-zinc-50 to-zinc-100 dark:from-zinc-700 dark:to-zinc-800 border-2 border-zinc-500/20 dark:border-zinc-500/10'
                      : rank === 3
                      ? 'bg-gradient-to-b from-orange-50 to-orange-100 dark:from-orange-800/20 dark:to-orange-900/40 border-2 border-orange-500/20 dark:border-orange-500/10'
                      : 'bg-muted'
                  }`}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.24, delay: .2*index, type: "spring", stiffness: 150 }}
                >
                  <div className="flex-1 flex items-center gap-4">
                    <div className="relative">
                      <div
                        className="w-10 h-10 md:w-14 md:h-14 rounded-full flex items-center justify-center text-white font-bold text-sm md:text-lg"
                        style={{ backgroundColor: player.color }}
                      >
                        <PlayerAvatar player={player} index={index} avatarStyle={game.avatarStyle} />
                      </div>
                      <div className={`absolute -bottom-2 -right-2 p-2 rounded-full bg-card border-1 font-semibold hidden md:inline-flex items-center justify-center w-8 h-8 ${
                        rank === 1 ? 'text-yellow-600 text-xl' :
                        rank === 2 ? 'text-muted-foreground text-xl' :
                        rank === 3 ? 'text-orange-600 text-xl' :
                        'text-muted-foreground text-md'
                      }`}>
                        {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`}
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-lg text-foreground flex items-center gap-2">
                        {profileIds?.has(player.id) ? (
                          <Link to={`/u/${player.id}`} className="hover:underline">
                            {player.name}
                          </Link>
                        ) : player.name}
                        {tied && (
                          <Tag size="sm" color="default" title="Tied with another player">
                            Tied
                          </Tag>
                        )}
                        {onClaimPlayer && claimablePlayerIds?.has(player.id) && (
                          <Button
                            variant="outline"
                            size="xs"
                            className="h-6 px-2 text-xs"
                            onClick={() => onClaimPlayer(player)}
                            title={`Link ${player.name}'s result to your account`}
                          >
                            That's me
                          </Button>
                        )}
                      </div>
                      <div className="text-muted-foreground text-xs md:text-sm">
                        <DelayedNumber value={player.totalScore} /> points • Avg: <DelayedNumber value={getAveragePerRound(player.totalScore)} /> per round
                      </div>
                    </div>
                  </div>
                  <div className="text-left md:text-right flex flex-row md:flex-col items-center md:justify-end gap-2 pl-14 md:pl-0">
                    {activeSystem ? (
                      <div className="md:text-right">
                        <div className="text-lg md:text-2xl font-bold text-foreground tabular-nums">
                          <DelayedNumber value={player.totalScore + (champPtsMap[player.id] ?? 0)} />
                        </div>
                        <div className="flex items-center gap-2">
                          {seasonRankChanges?.[player.id] && (
                            <SeasonRankBadge change={seasonRankChanges[player.id]} />
                          )}
                          <div className="inline-flex items-center text-xs text-muted-foreground tabular-nums">
                            {player.totalScore} pts | Rank: {champPtsMap[player.id] ?? 0} pts
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="text-sm text-muted-foreground">
                          Final Score
                        </div>
                        <div className="text-lg md:text-2xl font-bold text-foreground">
                          <DelayedNumber value={player.totalScore} />
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
                );
              })}
            </div>
          </Panel>

          <GameMomentsCard game={game} />

          <Panel padding="none" className="p-6 mb-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-2xl font-bold text-foreground">
                Score Progression
              </h3>
              <button
                onClick={() => setIsFullscreen(true)}
                className="p-2 rounded-lg hover:bg-muted transition-colors z-10"
                title="Expand chart to fullscreen"
              >
                <Maximize2 className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
            <ScoreProgressChart players={game.players} setIsFullscreen={setIsFullscreen} isFullscreen={isFullscreen} isDark={document.documentElement.classList.contains('dark')} />
          </Panel>

          <Panel ref={ref} padding="none" className="p-6 mb-28">
            <h3 className="text-2xl font-bold text-foreground mb-6">
              Game Statistics
            </h3>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-4 md:gap-6">
              {maxZeroStreak > 0 && (
                <div className="flex flex-col justify-center gap-1 rounded-lg col-span-1 md:col-span-4 bg-muted md:min-h-[4.5rem] overflow-hidden">
                  <div className="text-center px-3 py-3">
                    <Tag leadingIcon={<CircleSlash2 />} color="error" title="Longest 0-point streak">
                      Longest 0-point streak
                    </Tag>
                    <div className="text-lg md:text-xl font-bold text-foreground leading-tight mt-2">
                      {playersWithLongestZeroStreak.map((p) => p.name).join(', ')}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      <DelayedNumber value={maxZeroStreak} delay={600} />{' '}
                      {maxZeroStreak === 1 ? 'round' : 'rounds'} in a row
                    </div>
                  </div>
                </div>
              )}
              {playersWithNoZeroRounds.length > 0 && (
                <div className="flex flex-col justify-center gap-1 rounded-lg col-span-1 md:col-span-4 bg-muted md:min-h-[4.5rem] overflow-hidden">
                  <div className="text-center px-3 py-3">
                    <Tag leadingIcon={<CheckCircle2 />} color="success" title="No scoreless rounds">
                      No scoreless rounds
                    </Tag>
                    <div className="text-lg md:text-xl font-bold text-foreground leading-tight mt-2">
                      {playersWithNoZeroRounds.map((p) => p.name).join(', ')}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      Scored in every round ({totalRounds} {totalRounds === 1 ? 'round' : 'rounds'}), never 0
                    </div>
                  </div>
                </div>
              )}
              <GameStat label={'Rounds Played'} value={totalRounds} icon={<Hash size={20}/>} />
              <GameStat label={'Players'} value={game.players.length} icon={<UsersRound size={20}/>} />
              <GameStat label={'Average Score'} value={averageScore} icon={<LandPlot size={20}/>} />
              <GameStat label={leaderTotalLabel} value={leaderTotal} icon={<Medal size={20}/>} />
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-4">
              {onEditGame && (
                <Button
                  variant="outline"
                  size={'sm'}
                  onClick={onEditGame}
                  className="transition p-4 flex items-center justify-center hover:bg-foreground/5 text-muted-foreground hover:text-foreground active:shadow-inner border-l border-border"
                >
                  <Pencil className="w-5 h-5 mr-1" />
                  Edit Game
                </Button>
              )}
              {onSaveTemplate && (
                <Button
                  variant="outline"
                  size={'sm'}
                  onClick={onSaveTemplate}
                  className="transition p-4 flex items-center justify-center hover:bg-foreground/5 text-muted-foreground hover:text-foreground active:shadow-inner border-l border-border"
                >
                  <BookmarkPlus className="w-5 h-5 mr-1" />
                  Save as Template
                </Button>
              )}
              {onDeleteGame && (
                <Button
                  variant="outline"
                  size={'sm'}
                  onClick={() => setIsConfirmingDelete(true)}
                  className="transition p-4 flex items-center justify-center hover:bg-red-500/10 text-muted-foreground hover:text-red-500 active:shadow-inner border-l border-border"
                >
                  <Trash2 className="w-5 h-5 mr-1" />
                  Delete Game
                </Button>
              )}
            </div>
          </Panel>

          {restartError && (
            <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-red-500 text-white text-sm font-medium shadow-lg whitespace-nowrap">
              {restartError}
            </div>
          )}

          <FixedActionBar columns={3} variant="subtle" maxWidth="380px" className="lg:max-w-fit">
            <FixedActionButton variant="subtle" onClick={onHome}>
              <Home className="w-6 h-6" />
              <span className="ml-2 font-medium">Home</span>
            </FixedActionButton>
            <FixedActionButton
              variant="subtle"
              onClick={onNewGame}
              className="border-x border-x-border"
            >
              <BadgePlus className="w-6 h-6" />
              <span className="ml-2 font-medium">New</span>
            </FixedActionButton>
            {onPlayAgainWithSamePlayers && (
              <FixedActionButton
                variant="subtle"
                onClick={onPlayAgainWithSamePlayers}
                disabled={isRestarting}
                className="disabled:opacity-60 disabled:pointer-events-none"
              >
                {isRestarting ? (
                  <Loader className="w-6 h-6 animate-spin" />
                ) : (
                  <Repeat className="w-6 h-6" />
                )}
                <span className="ml-2 font-medium">Restart</span>
              </FixedActionButton>
            )}
          </FixedActionBar>

          <Modal open={isConfirmingDelete} onClose={() => setIsConfirmingDelete(false)} className="max-w-sm">
            <div className="flex items-center gap-3 mb-3">
              <Trash2 className="w-5 h-5 text-red-500 shrink-0" />
              <h2 className="text-lg font-bold">Delete game?</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-6">
              This will permanently delete <span className="font-medium text-foreground">{game.name}</span> and all its scores. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setIsConfirmingDelete(false)}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => { setIsConfirmingDelete(false); onDeleteGame?.(); }}
                className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-colors"
              >
                Delete
              </button>
            </div>
          </Modal>
        </div>
      </div>
    </TooltipProvider>
  );
};