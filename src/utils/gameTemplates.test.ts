import { describe, expect, it } from 'vitest';
import type { Game } from '../types/game';
import { playersFromTemplate, templateConfigFromGame } from './gameTemplates';

const game: Game = {
  id: 'g', name: 'Hearts (Rematch 2)', rounds: [], currentRound: 12, maxRounds: 12, plannedRounds: 10,
  collectProposedScores: false, ranking: 'low-wins', targetScore: 100,
  scoringRules: { moonScore: 26 }, avatarStyle: 'text', gameType: 'standard', status: 'completed',
  createdAt: '', updatedAt: '',
  players: [{ id: 'p1', name: 'Amy', color: '#f00', avatar: 'a', totalScore: 80, roundScores: [40, 40], proposedScore: 3 }],
};

describe('game templates', () => {
  it('saves the setup without scores or rematch suffixes', () => {
    expect(templateConfigFromGame(game)).toEqual({
      gameName: 'Hearts',
      maxRounds: 10,
      collectProposedScores: false,
      ranking: 'low-wins',
      targetScore: 100,
      scoringRules: { moonScore: 26 },
      avatarStyle: 'text',
      players: [{ id: 'p1', name: 'Amy', color: '#f00', avatar: 'a' }],
    });
  });

  it('starts players from zero', () => {
    expect(playersFromTemplate(templateConfigFromGame(game))).toEqual([
      { id: 'p1', name: 'Amy', color: '#f00', avatar: 'a', totalScore: 0, roundScores: [] },
    ]);
  });

  it('leaves out cleared house rules', () => {
    expect(templateConfigFromGame({ ...game, scoringRules: {} })).not.toHaveProperty('scoringRules');
  });
});
