import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AvatarStyle, Game } from '../types/game';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = (supabaseUrl && supabaseAnonKey)
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export const isSupabaseConfigured = (): boolean => {
  return supabase !== null;
};

export interface GameRow {
  id: string;
  name: string;
  players: Game['players'];
  rounds: Game['rounds'];
  current_round: number;
  max_rounds: number;
  planned_rounds?: number | null;
  collect_proposed_scores: boolean;
  ranking: Game['ranking'];
  target_score?: number | null;
  scoring_rules?: Game['scoringRules'] | null;
  avatar_style?: AvatarStyle;
  game_type: 'standard' | 'custom';
  status: 'setup' | 'in-progress' | 'completed';
  created_at: string;
  updated_at: string;
  league_id?: string | null;
  season_id?: string | null;
  score_recorded_by?: string | null;
}

export interface GameHistoryRow {
  id?: string;
  game_id: string;
  action: string;
  game_state: Game;
  timestamp: string;
}

export const gameToRow = (game: Game): GameRow => ({
  id: game.id,
  name: game.name,
  players: game.players,
  rounds: game.rounds,
  current_round: game.currentRound,
  max_rounds: game.maxRounds,
  // Only sent once a game has been auto-extended (see migration 023).
  ...(game.plannedRounds !== undefined ? { planned_rounds: game.plannedRounds } : {}),
  collect_proposed_scores: game.collectProposedScores,
  ranking: game.ranking,
  target_score: game.targetScore ?? null,
  // Only sent for games with house rules (see migration 024).
  ...(game.scoringRules !== undefined ? { scoring_rules: game.scoringRules } : {}),
  avatar_style: game.avatarStyle,
  game_type: game.gameType,
  status: game.status,
  created_at: game.createdAt,
  updated_at: game.updatedAt,
  league_id: game.league_id ?? null,
  season_id: game.season_id ?? null,
  score_recorded_by: game.score_recorded_by ?? null,
});

export const rowToGame = (row: GameRow): Game => ({
  id: row.id,
  name: row.name,
  players: row.players,
  rounds: row.rounds,
  currentRound: row.current_round,
  maxRounds: row.max_rounds,
  plannedRounds: row.planned_rounds ?? undefined,
  collectProposedScores: row.collect_proposed_scores,
  ranking: row.ranking ?? 'high-wins',
  targetScore: row.target_score ?? undefined,
  scoringRules: row.scoring_rules ?? undefined,
  avatarStyle: row.avatar_style,
  gameType: row.game_type,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  league_id: row.league_id ?? null,
  season_id: row.season_id ?? null,
  score_recorded_by: row.score_recorded_by ?? null,
});
