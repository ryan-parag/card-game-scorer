import type { AvatarStyle, Game, GameRanking, Player, ScoringRules } from '../types/game';
import { baseGameName } from './rematchName';

// Everything needed to set up a new game the same way again.
export interface GameTemplateConfig {
  gameName: string;
  maxRounds: number;
  collectProposedScores: boolean;
  ranking: GameRanking;
  targetScore?: number;
  scoringRules?: ScoringRules;
  avatarStyle?: AvatarStyle;
  players: Pick<Player, 'id' | 'name' | 'color' | 'avatar'>[];
}

export interface GameTemplate {
  id: string;
  name: string;
  config: GameTemplateConfig;
  created_at: string;
}

// Uses the rounds the game was set up with, not any added chasing a target.
export function templateConfigFromGame(game: Game): GameTemplateConfig {
  return {
    gameName: baseGameName(game.name),
    maxRounds: game.plannedRounds ?? game.maxRounds,
    collectProposedScores: game.collectProposedScores,
    ranking: game.ranking ?? 'high-wins',
    ...(game.targetScore !== undefined ? { targetScore: game.targetScore } : {}),
    ...(game.scoringRules && Object.keys(game.scoringRules).length > 0 ? { scoringRules: game.scoringRules } : {}),
    ...(game.avatarStyle ? { avatarStyle: game.avatarStyle } : {}),
    players: game.players.map(({ id, name, color, avatar }) => ({ id, name, color, avatar })),
  };
}

export function playersFromTemplate(config: GameTemplateConfig): Player[] {
  return config.players.map((p) => ({ ...p, totalScore: 0, roundScores: [] }));
}
