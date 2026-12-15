import React, { useState, useEffect } from 'react';
import { RotateCcw, Trophy, ChevronRight, Check, CircleDashed, ChevronDown, GripVertical, Plus, ShieldHalf, CalendarDays, Trash2, PencilLine, ClipboardPen, Users, BookmarkPlus, ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Game, GameRound, Player, ScoringRules } from '../types/game';
import { applyRoundRules, roundFor, ADJUSTMENT_LABELS, draftFromRules, rulesFromDraft } from '../utils/scoringRules';
import { ScoringRulesFields } from './ScoringRulesFields';
import { resolveRanking, rankPlayers, getWinners, playersAtTarget } from '../utils/playerRanking';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Panel } from './ui/Panel';
import { Modal } from './ui/Modal';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Reorder, useDragControls } from 'motion/react'
import { PlayerAvatar } from './ui/PlayerAvatar';
import NumberFlow from '@number-flow/react';
import NumberInput from './ui/NumberInput';
import { LeagueMember, League, computeSeasonStatus } from '../hooks/useLeagues';
import { FixedActionBar, FixedActionButton } from './ui/FixedActionBar';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from './ui/dropdown-menu';
import { generateAvatarSeed } from '../utils/avatar';
import HoverShim from './ui/HoverShim';
import { Tag } from './ui/tag';
import { WinProbabilityCard } from './WinProbabilityCard';
import { SyncStatusBadge } from './ui/SyncStatusBadge';
import { LiveShareButton } from './LiveShareButton';
import { useWakeLock } from '../hooks/useWakeLock';
import { haptic } from '../utils/haptics';

const EditPlayerRow: React.FC<{
  player: Player;
  canRemove: boolean;
  onRemove: () => void;
  onUpdate: (updates: Partial<Player>) => void;
}> = ({ player, canRemove, onRemove, onUpdate }) => {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={player}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-2 list-none"
    >
      <div
        onPointerDown={(e) => controls.start(e)}
        className="p-1.5 rounded-lg cursor-grab active:cursor-grabbing touch-none text-muted-foreground hover:text-foreground hover:bg-muted transition-colors select-none shrink-0"
        title="Drag to reorder"
      >
        <GripVertical className="w-4 h-4" />
      </div>
      <Input
        type="text"
        value={player.name}
        onChange={(e) => onUpdate({ name: e.target.value })}
        className="flex-1 py-2 lg:py-2 text-sm lg:text-sm"
      />
      <Button variant="outline" onClick={onRemove} disabled={!canRemove}>Remove</Button>
    </Reorder.Item>
  );
};

const ADJUSTMENT_ICONS = { 'shot-moon': '🌙', 'moon-penalty': '+', 'target-reset': '↺' } as const;

// Marks a score that a scoring rule changed, with what was entered.
const AdjustmentBadge = ({ round, playerId }: { round: GameRound | undefined; playerId: string }) => {
  const kind = round?.adjustments?.[playerId];
  if (!round || !kind) return null;
  const label = `${ADJUSTMENT_LABELS[kind]} (entered ${round.scores[playerId] ?? 0})`;
  return (
    <span
      title={label}
      aria-label={label}
      className="absolute top-0.5 right-0.5 z-10 text-[10px] leading-none px-1 py-0.5 rounded bg-muted text-muted-foreground pointer-events-auto"
    >
      {ADJUSTMENT_ICONS[kind]}
    </span>
  );
};

interface ScoreInterfaceProps {
  game: Game;
  onUpdateScore: (playerId: string, roundIndex: number, score: number) => void;
  onUpdateProposedScore: (playerId: string, score: number | undefined) => void;
  onSetMaxRounds: (newMaxRounds: number) => void;
  onSetCollectProposedScores: (collectProposedScores: boolean) => void;
  onSetRanking: (ranking: Game['ranking']) => void;
  onSetTargetScore: (targetScore: number | undefined) => void;
  onSetScoringRules: (scoringRules: ScoringRules | undefined) => void;
  onSaveTemplate?: () => void;
  onNextRound: () => void;
  onCompleteGame: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onBack: () => void;
  onGoToRound: (roundNumber: number) => void;
  onAddPlayer: () => void;
  onRemovePlayer: (playerId: string) => void;
  onUpdatePlayer: (playerId: string, updates: Partial<Game['players'][number]>) => void;
  onReorderPlayers: (players: Player[]) => void;
  isDark: boolean;
  scoreKeeperName?: string | null;
  leagueMembers?: LeagueMember[];
  leagueName?: string | null;
  seasonName?: string | null;
  availableLeagues?: League[];
  onSetLeague?: (leagueId: string | null, seasonId: string | null) => void;
  onDeleteGame?: () => void;
  // Live sharing needs the game to reach the server, which requires being signed in.
  canShareLive?: boolean;
}

export const ScoreInterface: React.FC<ScoreInterfaceProps> = ({
  game,
  onUpdateScore,
  onUpdateProposedScore,
  onSetMaxRounds,
  onSetCollectProposedScores,
  onSetRanking,
  onSetTargetScore,
  onSetScoringRules,
  onSaveTemplate,
  onNextRound,
  onCompleteGame,
  onUndo,
  canUndo,
  onBack: _onBack,
  onGoToRound,
  onAddPlayer,
  onRemovePlayer,
  onUpdatePlayer,
  onReorderPlayers,
  scoreKeeperName,
  leagueMembers,
  leagueName,
  seasonName,
  availableLeagues = [],
  onSetLeague,
  onDeleteGame,
  canShareLive = false,
}) => {
  const [showingProposed, setShowingProposed] = useState(
    game.collectProposedScores && game.currentRound < game.maxRounds
  );
  const [isEditingPlayers, setIsEditingPlayers] = useState(false);
  const [isSettingRounds, setIsSettingRounds] = useState(false);
  const [isEditingScoringMethod, setIsEditingScoringMethod] = useState(false);
  const [selectedRanking, setSelectedRanking] = useState<Game['ranking']>(resolveRanking(game));
  const [targetScoreInput, setTargetScoreInput] = useState<string>(game.targetScore?.toString() ?? '');
  const [rulesDraft, setRulesDraft] = useState(() => draftFromRules(game.scoringRules));
  const [roundsInput, setRoundsInput] = useState(game.maxRounds);
  const [focusedPlayerIndex, setFocusedPlayerIndex] = useState(0);
  const [isEditingLeague, setIsEditingLeague] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isConfirmingEndGame, setIsConfirmingEndGame] = useState(false);
  const [dismissedTargetRound, setDismissedTargetRound] = useState<number | null>(null);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(game.league_id ?? null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(game.season_id ?? null);

  useWakeLock(game.status === 'in-progress');

  useEffect(() => {
    if (!game.collectProposedScores) {
      setShowingProposed(false);
    }
  }, [game.collectProposedScores]);

  useEffect(() => {
    if (isEditingScoringMethod) {
      setSelectedRanking(resolveRanking(game));
      setTargetScoreInput(game.targetScore?.toString() ?? '');
      setRulesDraft(draftFromRules(game.scoringRules));
    }
  }, [isEditingScoringMethod, game]);

  useEffect(() => {
    setFocusedPlayerIndex(0);
  }, [game.currentRound]);

  const focusPlayerInput = (index: number) => {
    const input = document.querySelector<HTMLInputElement>(
      `[data-player-round-input="${index}"]`
    );
    input?.focus();
    input?.select();
  };

  const focusPlayerBidInput = (index: number) => {
    const input = document.querySelector<HTMLInputElement>(
      `[data-player-bid-input="${index}"]`
    );
    input?.focus();
    input?.select();
  };

  const handleNextPhase = () => {
    if (showingProposed) {
      haptic('light');
      setShowingProposed(false);
      setFocusedPlayerIndex(0);
      setTimeout(() => focusPlayerInput(0), 50);
    } else if (game.currentRound < game.maxRounds || willAutoExtend) {
      haptic('medium');
      onNextRound();
      setFocusedPlayerIndex(0);
      if (game.collectProposedScores) {
        setShowingProposed(true);
        setTimeout(() => focusPlayerBidInput(0), 50);
      } else {
        setTimeout(() => focusPlayerInput(0), 50);
      }
    } else {
      haptic('success');
      onCompleteGame();
    }
  };

  const isRoundComplete = (roundIndex: number) =>
    game.players.every(p => p.roundScores[roundIndex] !== undefined);

  const handleRoundClick = (roundNumber: number) => {
    if (roundNumber <= game.currentRound - 1) {
      onGoToRound(roundNumber);
    }
  };

  const canProceed = showingProposed 
    ? game.players.every(p => p.proposedScore !== undefined && p.proposedScore !== null && p.proposedScore >= 0)
    : game.players.every(p => p.roundScores[game.currentRound - 1] !== undefined);

  // What the totals will be once this round's scoring rules apply (they're
  // applied when the round ends), so target checks match what will happen.
  const scoredGame = applyRoundRules(game, game.currentRound - 1);
  const playersOverTarget = playersAtTarget(scoredGame);
  const showEndGameBanner = playersOverTarget.length > 0
    && game.status !== 'completed'
    && dismissedTargetRound !== game.currentRound;
  const willAutoExtend = !!game.targetScore
    && playersOverTarget.length === 0
    && game.currentRound === game.maxRounds
    && game.status !== 'completed';
  const projectedWinners = getWinners(game.players, resolveRanking(game));

  const rankedStandings = rankPlayers(game.players, resolveRanking(game));
  const standingsGroups: { rank: number; tied: boolean; entries: { player: Player; index: number }[] }[] = [];
  rankedStandings.forEach(({ player, rank, tied }, index) => {
    const lastGroup = standingsGroups[standingsGroups.length - 1];
    if (lastGroup && lastGroup.rank === rank) {
      lastGroup.entries.push({ player, index });
    } else {
      standingsGroups.push({ rank, tied, entries: [{ player, index }] });
    }
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-secondary p-4">
      <div className="w-full max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 mt-20 md:mt-14">
          <div className="flex flex-col items-start gap-4">
            <div>
              <div className="flex items-center">
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  {game.name}
                </h1>
              </div>
              {
                leagueName && (
                  <div className="flex items-center gap-2 py-1">
                    {leagueName && (
                      <Link
                        to={`/leagues/${game.league_id}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-muted text-foreground hover:bg-muted/80 transition-colors"
                      >
                        <ShieldHalf className="w-3 h-3 shrink-0" />
                        {leagueName}
                      </Link>
                    )}
                    {seasonName && (
                      <Link
                        to={`/leagues/${game.league_id}/seasons/${game.season_id}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-muted text-foreground hover:bg-muted/80 transition-colors"
                      >
                        <CalendarDays className="w-3 h-3 shrink-0" />
                        {seasonName}
                      </Link>
                    )}
                  </div>
                )
              }
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                <div className="text-sm text-muted-foreground">Round {game.currentRound} of {game.maxRounds}</div>
                <div className="px-1 py-0.5 rounded-sm inline-flex items-center text-xs bg-blue-500/20 border border-blue-500/30 text-blue-600 dark:text-blue-400">
                  <CircleDashed className="w-4 h-4 mr-1" />
                  In Progress
                </div>
                <SyncStatusBadge gameId={game.id} />
                <span className="text-xs text-muted-foreground w-full sm:w-auto">
                  {resolveRanking(game) === 'low-wins' ? 'Lowest score wins' : 'Highest score wins'}
                </span>
                {scoreKeeperName && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground w-full sm:w-auto">
                    <ClipboardPen className="w-3 h-3 shrink-0" />
                    Kept by {scoreKeeperName}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl p-4 mb-6 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-foreground">
              Game Progress
            </span>
            <span className="text-sm text-muted-foreground">
              <NumberFlow value={Math.round((game.currentRound / game.maxRounds) * 100)} />%
            </span>
          </div>
          <div className="w-full bg-muted rounded-full h-3">
            <div
              className="bg-primary h-3 rounded-full transition-all duration-500"
              style={{ width: `${(game.currentRound / game.maxRounds) * 100}%` }}
            ></div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-6">
          <div className="w-auto inline-flex items-center gap-0 overflow-hidden border border-input rounded-xl">
            <Button
              onClick={() => { haptic('light'); onUndo(); }}
              disabled={!canUndo}
              variant="ghost"
              className="p-3 bg-card transition-all duration-200 disabled:opacity-50 rounded-none border-r border-input"
            >
              <RotateCcw size={16} />
              <span className="ml-1 inline-flex md:hidden">Undo</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="p-3 bg-card transition-all duration-200 disabled:opacity-50 rounded-none"
                >
                  <span className="mr-1">Game options</span>
                  <ChevronDown size={16} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onClick={() => { setRoundsInput(game.maxRounds); setIsSettingRounds(true); }}>
                  <ClipboardList size={16} />
                  Edit Rounds
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setIsEditingScoringMethod(true)}>
                  <PencilLine size={16} />
                  Edit Game
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setIsEditingPlayers(true)}>
                  <Users size={16} />
                  {game.players.length} Players
                </DropdownMenuItem>
                {availableLeagues.length > 0 && (
                  <DropdownMenuItem
                    onClick={() => { setSelectedLeagueId(game.league_id ?? null); setSelectedSeasonId(game.season_id ?? null); setIsEditingLeague(true); }}
                  >
                    <ShieldHalf size={16} />
                    League
                  </DropdownMenuItem>
                )}
                {onSaveTemplate && (
                  <DropdownMenuItem onClick={onSaveTemplate}>
                    <BookmarkPlus size={16} />
                    Save as Template
                  </DropdownMenuItem>
                )}
                {onDeleteGame && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onClick={() => setIsConfirmingDelete(true)}>
                      <Trash2 size={16} />
                      Delete Game
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {canShareLive && game.status !== 'completed' && <LiveShareButton gameId={game.id} isLeagueGame={!!game.league_id} />}
        </div>
        {
          showingProposed && (
            <h4 className="font-bold text-xl mb-4">Collecting Bids - Round {game.currentRound} of {game.maxRounds}</h4>
          )
        }
        {showEndGameBanner && (
          <div className="flex items-center justify-between flex-wrap gap-3 mb-6 px-4 py-3 rounded-xl bg-blue-100 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900">
            <div className="flex items-center gap-2 text-sm text-blue-800 dark:text-blue-300">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>
                {resolveRanking(game) === 'high-wins'
                  ? playersOverTarget.length === 1
                    ? `${playersOverTarget[0].name} reached the target!`
                    : `${playersOverTarget.length} players have reached the target!`
                  : `${playersOverTarget.length === 1
                    ? `${playersOverTarget[0].name} has`
                    : `${playersOverTarget.length} players have`} reached ${game.targetScore} points — lowest score wins.`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="outline" onClick={() => setDismissedTargetRound(game.currentRound)}>
                Keep Playing
              </Button>
              <Button onClick={() => setIsConfirmingEndGame(true)}>
                End Game Now
              </Button>
            </div>
          </div>
        )}
        {!showEndGameBanner && willAutoExtend && (
          <div className="flex items-center justify-between flex-wrap gap-3 mb-6 px-4 py-3 rounded-xl bg-muted border border-border">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CircleDashed className="w-4 h-4 shrink-0" />
              <span>
                Last round, but no one's reached {game.targetScore} points yet — an extra round will be added automatically.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="outline" onClick={() => setIsConfirmingEndGame(true)}>
                End Game Anyway
              </Button>
            </div>
          </div>
        )}
        <Panel border="none" animate={false} padding="none" className="overflow-hidden mb-6">
          <div className="overflow-x-auto overflow-y-hidden relative">
            <Table>
              <TableHeader className="bg-muted">
                <TableRow>
                  <TableHead className="sticky left-0 z-10 bg-muted min-w-[120px] lg:min-w-[180px]">
                    Player
                  </TableHead>
                  {showingProposed ? (
                    <TableHead className="text-center">
                      Bid
                    </TableHead>
                  ) : (
                    <>
                      {Array.from({ length: game.maxRounds }, (_, i) => (
                        <TableHead
                          key={i}
                          className={`text-center min-w-[80px] transition-colors ${
                            i === game.currentRound - 1 ? 'bg-blue-100 dark:bg-blue-900' : ''
                          } ${i <= game.currentRound - 1 ? 'cursor-pointer hover:bg-muted hover:scale-105 transform' : 'opacity-50 cursor-not-allowed'}`}
                          onClick={() => handleRoundClick(i + 1)}
                          title={i <= game.currentRound - 1 ? `Click to edit Round ${i + 1} scores` : `Round ${i + 1} not yet played`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>R{i + 1}</span>
                            {i <= game.currentRound - 1 && isRoundComplete(i) && (
                              <Check
                                className="w-3.5 h-3.5 text-green-600 dark:text-green-400"
                                aria-label="All scores entered"
                              />
                            )}
                          </div>
                        </TableHead>
                      ))}
                      <TableHead className="text-center bg-muted text-foreground sticky right-0 z-10 min-w-[80px]">
                        Total
                      </TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {game.players.map((player, playerIndex) => (
                  <TableRow
                    key={player.id}
                    className={`transition-colors relative ${
                      playerIndex === focusedPlayerIndex
                        ? 'bg-black/5 dark:bg-white/10'
                        : playerIndex % 2 === 0 ? 'bg-card' : 'bg-secondary'
                    }`}
                  >
                    <TableCell className="sticky left-0 z-0 bg-inherit border-r border-border">
                      <div className="flex items-center gap-3">
                        <div
                          className="hidden md:w-8 md:h-8 md:text-sm md:font-semibold lg:font-bold lg:text-base lg:w-10 lg:h-10 rounded-full md:flex items-center justify-center text-white"
                          style={{ backgroundColor: player.color }}
                        >
                        {
                          playerIndex === focusedPlayerIndex ? (
                            <div className="h-full w-full rounded-full inline-flex items-center justify-center bg-foreground text-background ring-2 ring-black/10 dark:ring-white/10 ring-offset-2">
                            <PencilLine/>
                            </div>
                          )
                          :
                          (
                            <PlayerAvatar player={player} index={playerIndex} avatarStyle={game.avatarStyle}/>
                          )
                        }
                        </div>
                        <span className="font-medium text-foreground">
                          {player.name}
                          {
                            showingProposed ? (
                              <>
                                <br/>
                                <span className="text-xs font-normal text-muted-foreground">Total score: {player.totalScore}</span>
                              </>
                            ) : (
                              <>
                                <br/>
                                <span className="text-xs font-normal text-muted-foreground">Last bid: {player.proposedScore !== undefined && player.proposedScore !== null ? player.proposedScore : '-'}</span>
                              </>
                            )
                          }
                        </span>
                      </div>
                    </TableCell>
                    
                    {showingProposed ? (
                      <TableCell className="p-1 min-w-20 max-w-24">
                        <div className="bidCell flex items-center justify-center gap-2 h-16">
                          <Input
                            type="tel"
                            value={player.proposedScore !== undefined && player.proposedScore !== null ? player.proposedScore : ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === '') {
                                onUpdateProposedScore(player.id, undefined);
                              } else {
                                const numValue = parseInt(value);
                                if (!isNaN(numValue)) {
                                  onUpdateProposedScore(player.id, numValue);
                                }
                              }
                            }}
                            onFocus={() => setFocusedPlayerIndex(playerIndex)}
                            data-player-bid-input={playerIndex}
                            placeholder="0"
                            className="w-full h-full rounded-none text-center text-xl font-bold text-foreground"
                          />
                        </div>
                      </TableCell>
                    ) : (
                      <>
                        {Array.from({ length: game.maxRounds }, (_, roundIndex) => (
                          <TableCell
                            key={roundIndex}
                            className={`text-center p-1 min-w-20 max-w-24 ${
                              roundIndex === game.currentRound - 1 ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                            }`}
                          >
                            {roundIndex <= game.currentRound - 1 ? (
                              <div className="relative h-full flex items-center justify-center gap-1">
                                <AdjustmentBadge round={roundFor(game, roundIndex)} playerId={player.id} />
                                <Input
                                  type="tel"
                                  value={player.roundScores[roundIndex] ?? ''}
                                  onChange={(e) => {
                                    const inputValue = e.target.value;
                                    const parsedValue = parseInt(inputValue, 10);
                                    if (inputValue === '') {
                                      onUpdateScore(player.id, roundIndex, 0);
                                    } else if (!Number.isNaN(parsedValue)) {
                                      onUpdateScore(player.id, roundIndex, parsedValue);
                                    }
                                  }}
                                  onFocus={() => {
                                    if (roundIndex === game.currentRound - 1) {
                                      setFocusedPlayerIndex(playerIndex);
                                    }
                                  }}
                                  {...(roundIndex === game.currentRound - 1
                                    ? { 'data-player-round-input': playerIndex }
                                    : {})}
                                  className="w-full h-16 rounded-none text-lg font-bold text-foreground"
                                />
                              </div>
                            ) : (
                              <span className="relative text-muted-foreground">
                                {player.roundScores[roundIndex] || '-'}
                                <AdjustmentBadge round={roundFor(game, roundIndex)} playerId={player.id} />
                              </span>
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="text-center sticky right-0 z-0 bg-inherit border-l border-border">
                          <span className="text-xl font-bold text-foreground">
                            <NumberFlow value={player.totalScore} />
                          </span>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>

        {!showingProposed && (
          <FixedActionBar columns={3} zIndexClassName="z-50" maxWidth="340px" minWidth="280px" transitionDelay={0.1}>
            {
              focusedPlayerIndex !== 0 && (
                <FixedActionButton
                  onClick={() => {
                    const prev = focusedPlayerIndex - 1;
                    if (prev >= 0) {
                      haptic('light');
                      setFocusedPlayerIndex(prev);
                      focusPlayerInput(prev);
                    }
                  }}
                  disabled={focusedPlayerIndex === 0}
                  divider="right"
                  className="flex-shrink-0 !rounded-none"
                >
                  <ChevronRight className="w-5 h-5 rotate-180" />
                  <span className="ml-1 font-semibold">Previous</span>
                </FixedActionButton>
              )
            }

            {focusedPlayerIndex < game.players.length - 1 ? (
              <FixedActionButton
                onClick={() => {
                  const next = focusedPlayerIndex + 1;
                  haptic('light');
                  setFocusedPlayerIndex(next);
                  focusPlayerInput(next);
                }}
                colSpan={focusedPlayerIndex === 0 ? 3 : 2}
              >
                <span className="mr-1 font-semibold">Next Player</span>
                <ChevronRight className="w-5 h-5" />
              </FixedActionButton>
            ) : (
              <FixedActionButton
                onClick={handleNextPhase}
                disabled={!canProceed}
                colSpan={focusedPlayerIndex === 0 ? 3 : 2}
              >
                {game.currentRound < game.maxRounds || willAutoExtend ? (
                  <>
                    <span className="mr-1 font-semibold">Next Round</span>
                    <ChevronRight className="w-5 h-5" />
                  </>
                ) : (
                  <>
                    <span className="mr-1 font-semibold">Complete Game</span>
                    <Trophy className="w-5 h-5" />
                  </>
                )}
              </FixedActionButton>
            )}
          </FixedActionBar>
        )}

        {showingProposed && (
          <FixedActionBar columns={3} maxWidth="340px" minWidth="280px" transitionDelay={0.1}>
            {focusedPlayerIndex !== 0 && (
              <FixedActionButton
                onClick={() => {
                  const prev = focusedPlayerIndex - 1;
                  haptic('light');
                  setFocusedPlayerIndex(prev);
                  focusPlayerBidInput(prev);
                }}
                className="flex-shrink-0 !rounded-none"
              >
                <span className="ml-1 font-semibold">Previous</span>
              </FixedActionButton>
            )}

            {focusedPlayerIndex < game.players.length - 1 ? (
              <FixedActionButton
                onClick={() => {
                  const next = focusedPlayerIndex + 1;
                  haptic('light');
                  setFocusedPlayerIndex(next);
                  focusPlayerBidInput(next);
                }}
                divider="left"
                colSpan={focusedPlayerIndex === 0 ? 3 : 2}
                className="flex-1"
              >
                <span className="mr-1 font-semibold">Next Player</span>
                <ChevronRight size={16} />
              </FixedActionButton>
            ) : (
              <FixedActionButton
                onClick={handleNextPhase}
                disabled={!canProceed}
                divider="left"
                colSpan={2}
                className="flex-1"
              >
                <span className="mr-1 font-semibold">Continue</span>
                <ChevronRight className="w-5 h-5" />
              </FixedActionButton>
            )}
          </FixedActionBar>
        )}

        {!showingProposed && (
          <Panel border="none" animate={false} padding="none" className="px-4 py-4 lg:px-6 lg:py-6 mb-6">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
              <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Trophy className="w-6 h-6 text-yellow-500" />
                Current Standings
              </h3>
              {(game.targetScore || game.scoringRules?.moonScore !== undefined) && (
                <span className="text-xs text-muted-foreground">
                  {game.targetScore && (
                    <>
                      {resolveRanking(game) === 'high-wins' ? 'Race to' : 'Game ends at'}{' '}
                      <span className="font-semibold text-foreground">{game.targetScore}</span> points
                    </>
                  )}
                  {game.targetScore && game.scoringRules?.exactTargetResetTo !== undefined && (
                    <> · exactly {game.targetScore} resets to {game.scoringRules.exactTargetResetTo}</>
                  )}
                  {game.scoringRules?.moonScore !== undefined && (
                    <>{game.targetScore ? ' · ' : ''}🌙 Shoot the moon at {game.scoringRules.moonScore}</>
                  )}
                </span>
              )}
            </div>
            <div className="space-y-3">
              {standingsGroups.map(({ rank, tied, entries }) => {
                const scoreInfo = (score: number) => (
                  <div className="text-right">
                    <div className="text-sm text-muted-foreground">
                      <NumberFlow value={score} /> points
                    </div>
                    {game.targetScore && resolveRanking(game) === 'high-wins' && (
                      <div className="text-xs">
                        {score >= game.targetScore ? (
                          <span className="font-medium text-yellow-600 dark:text-yellow-400">Reached target!</span>
                        ) : (
                          <span className="text-muted-foreground">
                            <NumberFlow value={game.targetScore - score} /> to win
                          </span>
                        )}
                      </div>
                    )}
                    {game.targetScore && resolveRanking(game) === 'low-wins' && (
                      <div className="text-xs">
                        {score >= game.targetScore ? (
                          <span className="font-medium text-red-600 dark:text-red-400">Reached {game.targetScore}</span>
                        ) : (
                          <span className="text-muted-foreground">
                            <NumberFlow value={game.targetScore - score} /> to go
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
                return (
                <div
                  key={rank}
                  className={`flex items-center gap-2 lg:gap-4 px-2 lg:px-4 py-2 rounded-xl relative ${
                    rank === 1
                      ? 'bg-yellow-100 dark:bg-yellow-900/20 border-2 border-yellow-300 dark:border-yellow-600'
                      : 'bg-secondary'
                  }`}
                >
                  <div className={`text-base lg:text-xl font-bold ${
                    rank === 1 ? 'text-yellow-600 dark:text-yellow-400' : 'text-muted-foreground'
                  }`}>
                    #<NumberFlow value={rank} />
                  </div>
                  {tied ? (
                    <>
                      <div className="flex -space-x-4 shrink-0">
                        {entries.map(({ player, index }) => (
                          <div
                            key={player.id}
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-lg border-2 border-card"
                            style={{ backgroundColor: player.color }}
                          >
                            <PlayerAvatar player={player} index={index} avatarStyle={game.avatarStyle} />
                          </div>
                        ))}
                      </div>
                      <div className="flex-1 flex justify-between items-center gap-2 min-w-0">
                        <div className="flex min-w-0 flex-1 gap-2 items-center">
                          <div className="font-semibold text-foreground truncate min-w-0" title={entries.map(({ player }) => player.name).join(', ')}>
                            {entries.map(({ player }) => player.name).join(', ')}
                          </div>
                          <div className="shrink-0 absolute -top-2 -left-2">
                            <Tag>
                              Tied
                            </Tag>
                          </div>
                        </div>
                        <div className="shrink-0">
                          {scoreInfo(entries[0].player.totalScore)}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center gap-4">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-lg shrink-0"
                        style={{ backgroundColor: entries[0].player.color }}
                      >
                        <PlayerAvatar player={entries[0].player} index={entries[0].index} avatarStyle={game.avatarStyle} />
                      </div>
                      <div className="flex-1 flex justify-between items-center">
                        <div className="font-semibold text-foreground">
                          {entries[0].player.name}
                        </div>
                        {scoreInfo(entries[0].player.totalScore)}
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </Panel>
        )}

        {!showingProposed && <WinProbabilityCard game={game} />}
      </div>
      {isEditingPlayers && (() => {
        const availableLeagueMembers = (leagueMembers ?? []).filter(
          m => !game.players.some(p => p.id === m.user_id)
        );
        const PLAYER_COLORS = [
          '#EF4444', '#F97316', '#F59E0B', '#84CC16',
          '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6',
          '#EC4899', '#F43F5E',
        ];
        const addLeagueMember = (member: LeagueMember) => {
          if (game.players.length >= 20) return;
          const name = member.profile.display_name ?? member.profile.email.split('@')[0];
          const newPlayer: Player = {
            id: member.user_id,
            name,
            color: PLAYER_COLORS[game.players.length % PLAYER_COLORS.length],
            avatar: generateAvatarSeed(name),
            totalScore: 0,
            roundScores: [],
          };
          onUpdatePlayer(newPlayer.id, newPlayer);
          onReorderPlayers([...game.players, newPlayer]);
        };
        return (
          <Modal open onClose={() => setIsEditingPlayers(false)} className="max-w-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Edit Players</h2>
              </div>
              <Reorder.Group
                as="div"
                axis="y"
                values={game.players}
                onReorder={onReorderPlayers}
                className="space-y-2 mb-4"
              >
                {game.players.map((p) => (
                  <EditPlayerRow
                    key={p.id}
                    player={p}
                    canRemove={game.players.length > 2}
                    onRemove={() => onRemovePlayer(p.id)}
                    onUpdate={(updates) => onUpdatePlayer(p.id, updates)}
                  />
                ))}
              </Reorder.Group>

              {leagueMembers && game.players.length < 20 && (
                <div className="border border-border rounded-xl p-3 mb-4 bg-secondary/40">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Add from league</p>
                    <button
                      onClick={onAddPlayer}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-input bg-muted text-xs text-muted-foreground hover:text-foreground transition-all duration-150 relative group overflow-hidden active:scale-[97%]"
                    >
                      <HoverShim />
                      <Plus className="w-3 h-3" />
                      Add Player
                    </button>
                  </div>
                  {availableLeagueMembers.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {availableLeagueMembers.map(member => {
                        const name = member.profile.display_name ?? member.profile.email.split('@')[0];
                        return (
                          <button
                            key={member.user_id}
                            onClick={() => addLeagueMember(member)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-input bg-muted text-xs transition-all duration-150 relative group overflow-hidden active:scale-[97%]"
                          >
                            <HoverShim />
                            <div className="w-4 h-4 rounded-full bg-muted-foreground/20 overflow-hidden flex-shrink-0 flex items-center justify-center">
                              {member.profile.avatar_url
                                ? <img src={member.profile.avatar_url} className="w-full h-full object-cover" alt={name} />
                                : <span className="text-[9px] font-semibold text-muted-foreground">{name[0]?.toUpperCase()}</span>
                              }
                            </div>
                            <span className="text-foreground">{name}</span>
                            <Plus className="w-3 h-3 text-muted-foreground" />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">All league members have been added.</p>
                  )}
                </div>
              )}

              <div className="flex justify-between">
                {!leagueMembers && (
                  <Button variant="outline" onClick={onAddPlayer}>Add Player</Button>
                )}
                {leagueMembers && <div />}
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setIsEditingPlayers(false)}>Cancel</Button>
                  <Button onClick={() => setIsEditingPlayers(false)}>Save</Button>
                </div>
              </div>
          </Modal>
        );
      })()}
      <Modal open={isEditingScoringMethod} onClose={() => setIsEditingScoringMethod(false)} className="max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Scoring &amp; leaderboard</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              You can switch anytime. Turning off Bid &amp; Score clears any bids in progress.
            </p>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              Scoring method
            </p>
            <div className="grid grid-cols-1 gap-3 mb-6">
              <Button
                type="button"
                onClick={() => onSetCollectProposedScores(false)}
                variant={!game.collectProposedScores ? 'default' : 'outline'}
                className="h-auto flex-col py-4 px-4 items-stretch text-left"
              >
                <div className="font-bold">Simple Scoring</div>
                <div className="text-xs opacity-75 font-normal">
                  Enter final scores at the end of each round
                </div>
              </Button>
              <Button
                type="button"
                onClick={() => onSetCollectProposedScores(true)}
                variant={game.collectProposedScores ? 'default' : 'outline'}
                className="h-auto flex-col py-4 px-4 items-stretch text-left"
              >
                <div className="font-bold">Bid &amp; Score</div>
                <div className="text-xs opacity-75 font-normal">
                  Collect proposed scores before rounds, then actual scores after
                </div>
              </Button>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              Leaderboard
            </p>
            <div className="grid grid-cols-1 gap-3">
              <Button
                type="button"
                onClick={() => setSelectedRanking('high-wins')}
                variant={selectedRanking === 'high-wins' ? 'default' : 'outline'}
                className="h-auto flex-col py-4 px-4 items-stretch text-left"
              >
                <div className="font-bold">Highest score wins</div>
                <div className="text-xs opacity-75 font-normal">Standings favor the most points</div>
              </Button>
              <Button
                type="button"
                onClick={() => setSelectedRanking('low-wins')}
                variant={selectedRanking === 'low-wins' ? 'default' : 'outline'}
                className="h-auto flex-col py-4 px-4 items-stretch text-left"
              >
                <div className="font-bold">Lowest score wins</div>
                <div className="text-xs opacity-75 font-normal">Standings favor the fewest points (e.g. golf)</div>
              </Button>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 mt-6">
              Target Score
            </p>
            <p className="text-xs text-muted-foreground mb-2">
              {selectedRanking === 'high-wins'
                ? 'Optional — set a score to race to. Standings will show how far each player is from winning.'
                : 'Optional — set a score that ends the game. Once anyone reaches it, the lowest score wins.'}
            </p>
            <Input
              type="tel"
              value={targetScoreInput}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^\d+$/.test(value)) {
                  setTargetScoreInput(value);
                }
              }}
              placeholder="No target score"
              className="max-w-[160px]"
            />
            {selectedRanking === 'low-wins' && (
              <>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 mt-6">
                  Scoring Rules
                </p>
                <p className="text-xs text-muted-foreground mb-3">
                  Optional house rules, applied as each round ends. Rounds already played keep their scores.
                </p>
                <ScoringRulesFields
                  draft={rulesDraft}
                  onChange={setRulesDraft}
                  targetScore={targetScoreInput.trim() === '' ? undefined : parseInt(targetScoreInput, 10)}
                />
              </>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsEditingScoringMethod(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  onSetRanking(selectedRanking);
                  const nextTarget = targetScoreInput.trim() !== ''
                    ? Math.max(1, parseInt(targetScoreInput, 10))
                    : undefined;
                  onSetTargetScore(nextTarget);
                  onSetScoringRules(selectedRanking === 'low-wins'
                    ? rulesFromDraft(rulesDraft, nextTarget !== undefined)
                    : undefined);
                  setIsEditingScoringMethod(false);
                }}
              >
                Done
              </Button>
            </div>
      </Modal>
      <Modal open={isEditingLeague} onClose={() => setIsEditingLeague(false)} className="max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold mb-4">League &amp; Season</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Associate this game with a league or season. This can be changed at any time.
            </p>

            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">League</p>
            <div className="flex flex-col gap-2 mb-6">
              <Button
                type="button"
                variant={selectedLeagueId === null ? 'default' : 'outline'}
                onClick={() => { setSelectedLeagueId(null); setSelectedSeasonId(null); }}
                className="h-auto py-3 px-4 items-start text-left justify-start"
              >
                <div className="font-bold">No league</div>
              </Button>
              {availableLeagues.map(league => (
                <Button
                  key={league.id}
                  type="button"
                  variant={selectedLeagueId === league.id ? 'default' : 'outline'}
                  onClick={() => { setSelectedLeagueId(league.id); setSelectedSeasonId(null); }}
                  className="h-auto py-3 px-4 items-start text-left justify-start gap-2"
                >
                  <ShieldHalf className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="font-bold">{league.name}</div>
                </Button>
              ))}
            </div>

            {selectedLeagueId && (() => {
              const league = availableLeagues.find(l => l.id === selectedLeagueId);
              const seasons = league?.seasons ?? [];
              if (seasons.length === 0) return null;
              return (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Season</p>
                  <div className="flex flex-col gap-2 mb-6">
                    <Button
                      type="button"
                      variant={selectedSeasonId === null ? 'default' : 'outline'}
                      onClick={() => setSelectedSeasonId(null)}
                      className="h-auto py-3 px-4 items-start text-left justify-start"
                    >
                      <div className="font-bold">No season</div>
                    </Button>
                    {seasons.map(season => {
                      const status = computeSeasonStatus(season.start_date, season.end_date);
                      return (
                        <Button
                          key={season.id}
                          type="button"
                          variant={selectedSeasonId === season.id ? 'default' : 'outline'}
                          onClick={() => setSelectedSeasonId(season.id)}
                          className="h-auto py-3 px-4 items-start text-left justify-start gap-2"
                        >
                          <CalendarDays className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">{season.name}</div>
                            <div className="text-xs opacity-75 font-normal capitalize">{status}</div>
                          </div>
                        </Button>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsEditingLeague(false)}>Cancel</Button>
              <Button onClick={() => {
                onSetLeague?.(selectedLeagueId, selectedSeasonId);
                setIsEditingLeague(false);
              }}>
                Save
              </Button>
            </div>
      </Modal>

      <Modal open={isConfirmingDelete} onClose={() => setIsConfirmingDelete(false)} className="max-w-sm">
            <div className="flex items-center gap-3 mb-3">
              <Trash2 className="w-5 h-5 text-red-500 shrink-0" />
              <h2 className="text-lg font-bold">Delete game?</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-6">
              This will permanently delete <span className="font-medium text-foreground">{game.name}</span> and all its scores. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsConfirmingDelete(false)}>Cancel</Button>
              <Button
                variant="destructive"
                onClick={() => { setIsConfirmingDelete(false); onDeleteGame?.(); }}
              >
                Delete
              </Button>
            </div>
      </Modal>

      <Modal open={isConfirmingEndGame} onClose={() => setIsConfirmingEndGame(false)} className="max-w-sm">
            <div className="flex items-center gap-3 mb-3">
              <Trophy className="w-5 h-5 text-yellow-500 shrink-0" />
              <h2 className="text-lg font-bold">End game now?</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-6">
              {projectedWinners.length > 1
                ? <>It's a tie: <span className="font-medium text-foreground">{projectedWinners.map((p) => p.name).join(' and ')}</span> are tied at {projectedWinners[0].totalScore} points.</>
                : <><span className="font-medium text-foreground">{projectedWinners[0]?.name}</span> wins with {projectedWinners[0]?.totalScore} points.</>}
              {' '}This will end the game before round {game.currentRound} of {game.maxRounds} is finished and cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsConfirmingEndGame(false)}>Cancel</Button>
              <Button
                onClick={() => { setIsConfirmingEndGame(false); onCompleteGame(); }}
              >
                End Game
              </Button>
            </div>
      </Modal>

      <Modal open={isSettingRounds} onClose={() => setIsSettingRounds(false)} className="max-w-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Set Total Rounds</h2>
            </div>
            <div className="space-y-3 flex text-center flex-col items-center p-4 bg-black/5 dark:bg-white/5 rounded-lg">
              <label className="block text-sm font-medium text-foreground">Number of Rounds</label>
              <NumberInput
                value={roundsInput}
                onChange={setRoundsInput}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsSettingRounds(false)}>Cancel</Button>
              <Button
                onClick={() => {
                  if (Number.isFinite(roundsInput)) {
                    onSetMaxRounds(roundsInput);
                    setIsSettingRounds(false);
                  }
                }}
              >
                Save
              </Button>
            </div>
      </Modal>
    </div>
  );
};