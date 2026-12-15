import type { Game, GameRound, RoundAdjustment, ScoringRules } from '../types/game';

export function hasScoringRules(rules: ScoringRules | undefined): rules is ScoringRules {
  return !!rules && (rules.moonScore !== undefined || rules.exactTargetResetTo !== undefined);
}

export function roundFor(game: Pick<Game, 'rounds'>, roundIndex: number): GameRound | undefined {
  return game.rounds.find((r) => r.roundNumber === roundIndex + 1);
}

// Applies the game's scoring rules to a finished round (zero-based index) and
// records what changed in game.rounds. Rounds are only adjusted once, and only
// when every player has a score for them, so this is safe to call whenever a
// round might be finishing.
export function applyRoundRules(game: Game, roundIndex: number): Game {
  const rules = game.scoringRules;
  if (!hasScoringRules(rules)) return game;
  if (roundFor(game, roundIndex)) return game;
  if (!game.players.every((p) => p.roundScores[roundIndex] !== undefined)) return game;

  const entered: Record<string, number> = {};
  game.players.forEach((p) => { entered[p.id] = p.roundScores[roundIndex]; });
  const scores = { ...entered };
  const adjustments: Record<string, RoundAdjustment> = {};

  const { moonScore, exactTargetResetTo } = rules;
  if (moonScore !== undefined && moonScore > 0 && game.players.length > 1) {
    const shooters = game.players.filter((p) => entered[p.id] === moonScore);
    const othersScoredNothing = game.players.every((p) => entered[p.id] === moonScore || entered[p.id] === 0);
    if (shooters.length === 1 && othersScoredNothing) {
      for (const p of game.players) {
        const shotMoon = p.id === shooters[0].id;
        scores[p.id] = shotMoon ? 0 : moonScore;
        adjustments[p.id] = shotMoon ? 'shot-moon' : 'moon-penalty';
      }
    }
  }

  if (exactTargetResetTo !== undefined && game.targetScore !== undefined) {
    for (const p of game.players) {
      const before = p.roundScores.slice(0, roundIndex).reduce((sum, s) => sum + s, 0);
      if (before + scores[p.id] === game.targetScore) {
        scores[p.id] = exactTargetResetTo - before;
        adjustments[p.id] = 'target-reset';
      }
    }
  }

  if (Object.keys(adjustments).length === 0) return game;

  const players = game.players.map((p) => {
    if (!(p.id in adjustments)) return p;
    const roundScores = [...p.roundScores];
    roundScores[roundIndex] = scores[p.id];
    return { ...p, roundScores, totalScore: roundScores.reduce((sum, s) => sum + s, 0) };
  });

  return {
    ...game,
    players,
    rounds: [
      ...game.rounds,
      { roundNumber: roundIndex + 1, scores: entered, completed: true, adjustments },
    ].sort((a, b) => a.roundNumber - b.roundNumber),
  };
}

export const ADJUSTMENT_LABELS: Record<RoundAdjustment, string> = {
  'shot-moon': 'Shot the moon',
  'moon-penalty': 'Someone shot the moon',
  'target-reset': 'Landed exactly on the target',
};

// How many times each player shot the moon this game.
export function moonShots(game: Pick<Game, 'rounds'>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const round of game.rounds) {
    for (const [playerId, kind] of Object.entries(round.adjustments ?? {})) {
      if (kind === 'shot-moon') counts[playerId] = (counts[playerId] ?? 0) + 1;
    }
  }
  return counts;
}

// Form state for the optional house rules: text inputs, so a field can be
// cleared while typing.
export interface ScoringRulesDraft {
  moonEnabled: boolean;
  moonScore: string;
  resetEnabled: boolean;
  resetTo: string;
}

export function draftFromRules(rules: ScoringRules | undefined): ScoringRulesDraft {
  return {
    moonEnabled: rules?.moonScore !== undefined,
    moonScore: String(rules?.moonScore ?? 26),
    resetEnabled: rules?.exactTargetResetTo !== undefined,
    resetTo: String(rules?.exactTargetResetTo ?? 50),
  };
}

// The target reset only means something when the game has a target score.
export function rulesFromDraft(draft: ScoringRulesDraft, hasTarget: boolean): ScoringRules | undefined {
  const rules: ScoringRules = {};
  const moon = parseInt(draft.moonScore, 10);
  const reset = parseInt(draft.resetTo, 10);
  if (draft.moonEnabled && moon > 0) rules.moonScore = moon;
  if (draft.resetEnabled && hasTarget && !isNaN(reset)) rules.exactTargetResetTo = reset;
  return Object.keys(rules).length > 0 ? rules : undefined;
}
