export type GameRanking = 'high-wins' | 'low-wins';

export type AvatarStyle = 'abstract' | 'text' | 'f1' | 'corp';

export interface Player {
  id: string;
  name: string;
  color: string;
  avatar: string;
  totalScore: number;
  roundScores: number[];
  proposedScore?: number;
}

// Optional house rules, mostly for lowest-score-wins games like Hearts.
export interface ScoringRules {
  // A player who scores exactly this in a round "shoots the moon": they get 0
  // and everyone else gets this many points instead.
  moonScore?: number;
  // A player whose total lands exactly on the target score drops to this total.
  exactTargetResetTo?: number;
}

// Why a player's round score differs from what was entered.
export type RoundAdjustment = 'shot-moon' | 'moon-penalty' | 'target-reset';

// A finished round that scoring rules changed. Only those rounds are recorded.
export interface GameRound {
  roundNumber: number;
  // Scores as entered, before any scoring rules.
  scores: { [playerId: string]: number };
  proposedScores?: { [playerId: string]: number };
  completed: boolean;
  adjustments?: { [playerId: string]: RoundAdjustment };
}

export interface Game {
  id: string;
  name: string;
  players: Player[];
  rounds: GameRound[];
  currentRound: number;
  maxRounds: number;
  // Rounds the game was set up with, recorded the first time a target score
  // adds an extra round, so a rematch starts with the original count.
  plannedRounds?: number;
  collectProposedScores: boolean;

  ranking: GameRanking;
  targetScore?: number;
  scoringRules?: ScoringRules;
  avatarStyle?: AvatarStyle;
  gameType: 'standard' | 'custom';
  status: 'setup' | 'in-progress' | 'completed';
  createdAt: string;
  updatedAt: string;
  league_id?: string | null;
  season_id?: string | null;
  created_by?: string | null;
  score_recorded_by?: string | null;
}

export interface GameHistory {
  action: string;
  gameState: Game;
  timestamp: string;
}