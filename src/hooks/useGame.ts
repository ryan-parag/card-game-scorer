import { useState, useCallback, useEffect, useRef } from 'react';
import { Game, Player, GameHistory, ScoringRules } from '../types/game';
import { saveGame, saveGameHistory, getGameHistory } from '../utils/storage';
import { playersAtTarget } from '../utils/playerRanking';
import { applyRoundRules, roundFor } from '../utils/scoringRules';

export const useGame = (initialGame?: Game) => {
  const [game, setGame] = useState<Game | null>(initialGame || null);
  const [history, setHistory] = useState<GameHistory[]>([]);
  const gameRef = useRef<Game | null>(game);
  const historyRef = useRef<GameHistory[]>(history);
  const scoreKeeperIdRef = useRef<string | null>(null);

  // Only edits are saved. Loading a game (or its undo history) must never
  // write it back: a viewer who can't save would park a stale copy on their
  // device, and a second device could overwrite newer scores just by opening it.
  const commitGame = useCallback((nextGame: Game) => {
    gameRef.current = nextGame;
    setGame(nextGame);
    saveGame(nextGame).catch(console.error);
  }, []);

  // An empty history is saved too, so undoing every step can't leave old
  // steps behind in storage to reappear after a reload.
  const commitHistory = useCallback((nextHistory: GameHistory[]) => {
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    const gameId = gameRef.current?.id;
    if (gameId) {
      saveGameHistory(gameId, nextHistory).catch(console.error);
    }
  }, []);

  useEffect(() => {
    if (!game?.id) return;
    let cancelled = false;
    historyRef.current = [];
    setHistory([]);
    getGameHistory(game.id)
      .then(loaded => {
        if (cancelled) return;
        // Keep any undo steps recorded while the history was still loading.
        const merged = [...loaded, ...historyRef.current].slice(-50);
        historyRef.current = merged;
        setHistory(merged);
      })
      .catch(console.error);
    return () => { cancelled = true; };
  }, [game?.id]);

  // Shows a game as it was loaded, without saving it or recording an undo step.
  const loadGame = useCallback((loadedGame: Game) => {
    gameRef.current = loadedGame;
    setGame(loadedGame);
  }, []);

  const updateGame = useCallback((updatedGame: Game, action: string = 'update') => {
    const currentState = gameRef.current;
    if (currentState) {
      // Steps are matched by timestamp when syncing, so keep them unique even
      // when two edits land in the same millisecond.
      const last = historyRef.current[historyRef.current.length - 1];
      const lastTime = last ? Date.parse(last.timestamp) : 0;
      const newEntry = {
        action,
        gameState: JSON.parse(JSON.stringify(currentState)),
        timestamp: new Date(Math.max(Date.now(), lastTime + 1)).toISOString()
      };
      commitHistory([...historyRef.current, newEntry].slice(-50));
    }
    commitGame(updatedGame);
  }, [commitGame, commitHistory]);

  const addPlayer = useCallback((player: Player) => {
    const game = gameRef.current;
    if (!game) return;

    const updatedGame = {
      ...game,
      players: [...game.players, player]
    };
    updateGame(updatedGame, 'add_player');
  }, [updateGame]);

  const updatePlayer = useCallback((playerId: string, updates: Partial<Player>) => {
    const game = gameRef.current;
    if (!game) return;

    const updatedGame = {
      ...game,
      players: game.players.map(p => 
        p.id === playerId ? { ...p, ...updates } : p
      )
    };
    updateGame(updatedGame, 'update_player');
  }, [updateGame]);

  const setScoreKeeper = useCallback((userId: string | null) => {
    scoreKeeperIdRef.current = userId;
  }, []);

  const updateScore = useCallback((playerId: string, roundIndex: number, score: number) => {
    const game = gameRef.current;
    if (!game) return;

    // Editing a round that scoring rules already changed starts it over from
    // the scores as entered, so the rules can be applied again below.
    const adjusted = roundFor(game, roundIndex);

    const updatedPlayers = game.players.map((player) => {
      const enteredScore = adjusted?.scores[player.id];
      if (player.id !== playerId && enteredScore === undefined) return player;

      const roundScores = [...player.roundScores];
      while (roundScores.length <= roundIndex) {
        roundScores.push(0);
      }
      roundScores[roundIndex] = player.id === playerId ? score : enteredScore!;

      return {
        ...player,
        roundScores,
        totalScore: roundScores.reduce((sum, s) => sum + s, 0),
      };
    });

    let updatedGame: Game = {
      ...game,
      players: updatedPlayers,
      rounds: adjusted ? game.rounds.filter(r => r !== adjusted) : game.rounds,
      score_recorded_by: scoreKeeperIdRef.current ?? game.score_recorded_by ?? null,
    };
    // Earlier rounds are already finished; the current one gets its rules
    // when the round ends.
    if (roundIndex < game.currentRound - 1) {
      updatedGame = applyRoundRules(updatedGame, roundIndex);
    }

    updateGame(updatedGame, 'update_score');
  }, [updateGame]);

  const updateProposedScore = useCallback((playerId: string, score: number | undefined) => {
    const game = gameRef.current;
    if (!game) return;

    const updatedGame = {
      ...game,
      players: game.players.map(p =>
        p.id === playerId ? { ...p, proposedScore: score } : p
      )
    };
    updateGame(updatedGame, 'update_proposed_score');
  }, [updateGame]);

  const removePlayer = useCallback((playerId: string) => {
    const game = gameRef.current;
    if (!game) return;

    const updatedGame = {
      ...game,
      players: game.players.filter(p => p.id !== playerId)
    };
    updateGame(updatedGame, 'remove_player');
  }, [updateGame]);

  const reorderPlayers = useCallback((players: Player[]) => {
    const game = gameRef.current;
    if (!game) return;
    updateGame({ ...game, players }, 'reorder_players');
  }, [updateGame]);

  const setMaxRounds = useCallback((newMaxRounds: number) => {
    const game = gameRef.current;
    if (!game) return;
    const safeMax = Math.max(1, Math.floor(newMaxRounds));

    const updatedPlayers = game.players.map((p) => {
      const trimmedScores = p.roundScores.slice(0, safeMax);
      return {
        ...p,
        roundScores: trimmedScores,
        totalScore: trimmedScores.reduce((sum, s) => sum + s, 0)
      };
    });

    const updatedGame = {
      ...game,
      players: updatedPlayers,
      rounds: game.rounds.filter(r => r.roundNumber <= safeMax),
      maxRounds: safeMax,
      // Choosing a round count by hand replaces the original plan.
      ...(game.plannedRounds !== undefined ? { plannedRounds: safeMax } : {}),
      currentRound: Math.min(game.currentRound, safeMax)
    };

    updateGame(updatedGame, 'set_max_rounds');
  }, [updateGame]);

  const setCollectProposedScores = useCallback((collectProposedScores: boolean) => {
    const game = gameRef.current;
    if (!game || game.collectProposedScores === collectProposedScores) return;

    const updatedPlayers = game.players.map((p) => ({
      ...p,
      ...(!collectProposedScores ? { proposedScore: undefined } : {})
    }));

    const updatedGame = {
      ...game,
      collectProposedScores,
      players: updatedPlayers
    };

    updateGame(updatedGame, 'set_scoring_method');
  }, [updateGame]);

  const setRanking = useCallback((ranking: Game['ranking']) => {
    const game = gameRef.current;
    if (!game) return;
    const current = game.ranking ?? 'high-wins';
    if (current === ranking) return;
    updateGame({ ...game, ranking }, 'set_ranking');
  }, [updateGame]);

  const setTargetScore = useCallback((targetScore: number | undefined) => {
    const game = gameRef.current;
    if (!game || game.targetScore === targetScore) return;
    updateGame({ ...game, targetScore }, 'set_target_score');
  }, [updateGame]);

  // Applies to rounds finished from now on; finished rounds keep their scores.
  const setScoringRules = useCallback((scoringRules: ScoringRules | undefined) => {
    const game = gameRef.current;
    if (!game) return;
    // Clearing saves {} rather than dropping the field, so the old rules are
    // overwritten in Supabase (undefined fields aren't sent).
    const next = scoringRules ?? (game.scoringRules ? {} : undefined);
    if (JSON.stringify(game.scoringRules) === JSON.stringify(next)) return;
    updateGame({ ...game, scoringRules: next }, 'set_scoring_rules');
  }, [updateGame]);

  const nextRound = useCallback(() => {
    const current = gameRef.current;
    if (!current) return;
    const game = applyRoundRules(current, current.currentRound - 1);

    const atLastRound = game.currentRound >= game.maxRounds;
    const noOneReachedTarget = game.targetScore !== undefined
      && playersAtTarget(game).length === 0;

    // On the last round, if nobody's hit the target score yet, keep the game
    // going by extending it a round rather than forcing a completion.
    const shouldAutoExtend = atLastRound && noOneReachedTarget;
    if (atLastRound && !shouldAutoExtend) return;

    const updatedPlayers = game.collectProposedScores
      ? game.players.map(p => ({ ...p, proposedScore: undefined }))
      : game.players;

    const updatedGame = {
      ...game,
      players: updatedPlayers,
      currentRound: game.currentRound + 1,
      maxRounds: shouldAutoExtend ? game.maxRounds + 1 : game.maxRounds,
      plannedRounds: shouldAutoExtend ? (game.plannedRounds ?? game.maxRounds) : game.plannedRounds,
    };
    updateGame(updatedGame, shouldAutoExtend ? 'auto_extend_round' : 'next_round');
  }, [updateGame]);

  const undo = useCallback(() => {
    const prev = historyRef.current;
    if (prev.length === 0) return;
    const lastState = prev[prev.length - 1];
    commitHistory(prev.slice(0, -1));
    commitGame(lastState.gameState);
  }, [commitGame, commitHistory]);

  const completeGame = useCallback(() => {
    const current = gameRef.current;
    if (!current) return;
    const game = applyRoundRules(current, current.currentRound - 1);

    const updatedGame = {
      ...game,
      status: 'completed' as const
    };
    updateGame(updatedGame, 'complete_game');
  }, [updateGame]);

  const setLeague = useCallback((leagueId: string | null, seasonId: string | null) => {
    const game = gameRef.current;
    if (!game) return;
    updateGame({ ...game, league_id: leagueId, season_id: seasonId }, 'set_league');
  }, [updateGame]);

  return {
    game,
    setGame: updateGame,
    loadGame,
    setScoreKeeper,
    addPlayer,
    removePlayer,
    reorderPlayers,
    updatePlayer,
    updateScore,
    updateProposedScore,
    setMaxRounds,
    setCollectProposedScores,
    setRanking,
    setTargetScore,
    setScoringRules,
    setLeague,
    nextRound,
    completeGame,
    undo,
    canUndo: history.length > 0
  };
};