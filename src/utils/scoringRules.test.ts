import { describe, expect, it } from 'vitest';
import type { Game, Player } from '../types/game';
import { applyRoundRules, moonShots } from './scoringRules';

const player = (id: string, roundScores: number[]): Player => ({
  id, name: id, color: '', avatar: '', roundScores, totalScore: roundScores.reduce((a, b) => a + b, 0),
});

const hearts = (players: Player[], overrides: Partial<Game> = {}): Game => ({
  id: 'g', name: 'Hearts', players, rounds: [], currentRound: 1, maxRounds: 10,
  collectProposedScores: false, ranking: 'low-wins', gameType: 'standard', status: 'in-progress',
  createdAt: '', updatedAt: '', targetScore: 100,
  scoringRules: { moonScore: 26, exactTargetResetTo: 50 },
  ...overrides,
});

const scores = (game: Game) => game.players.map(p => p.roundScores);

describe('applyRoundRules', () => {
  it('gives everyone else the points when a player shoots the moon', () => {
    const game = applyRoundRules(hearts([player('a', [26]), player('b', [0]), player('c', [0])]), 0);
    expect(scores(game)).toEqual([[0], [26], [26]]);
    expect(game.players.map(p => p.totalScore)).toEqual([0, 26, 26]);
    expect(game.rounds[0]).toMatchObject({ roundNumber: 1, scores: { a: 26, b: 0, c: 0 } });
    expect(moonShots(game)).toEqual({ a: 1 });
  });

  it('leaves an ordinary round alone', () => {
    const before = hearts([player('a', [20]), player('b', [6])]);
    expect(applyRoundRules(before, 0)).toBe(before);
  });

  it('only counts as the moon when everyone else scored nothing', () => {
    const before = hearts([player('a', [26]), player('b', [1])]);
    expect(applyRoundRules(before, 0)).toBe(before);
  });

  it('only adjusts a round once', () => {
    const once = applyRoundRules(hearts([player('a', [26]), player('b', [0])]), 0);
    expect(applyRoundRules(once, 0)).toBe(once);
  });

  it('waits until every player has a score for the round', () => {
    const before = hearts([player('a', [26]), player('b', [])]);
    expect(applyRoundRules(before, 0)).toBe(before);
  });

  it('resets a total that lands exactly on the target', () => {
    const game = applyRoundRules(hearts([player('a', [90, 10]), player('b', [40, 16])]), 1);
    expect(game.players.map(p => p.totalScore)).toEqual([50, 56]);
    expect(game.rounds[0].adjustments).toEqual({ a: 'target-reset' });
  });

  it('does nothing without rules', () => {
    const before = hearts([player('a', [26]), player('b', [0])], { scoringRules: undefined });
    expect(applyRoundRules(before, 0)).toBe(before);
  });
});
