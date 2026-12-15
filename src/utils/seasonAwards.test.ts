import { describe, expect, it } from 'vitest';
import type { Game, Player } from '../types/game';
import { computeSeasonAwards } from './seasonAwards';

const player = (id: string, roundScores: number[]): Player => ({
  id, name: id, color: '', avatar: '', roundScores, totalScore: roundScores.reduce((a, b) => a + b, 0),
});

let n = 0;
const game = (players: Player[], name = 'Rummy'): Game => ({
  id: `g${++n}`, name, players, rounds: [], currentRound: 2, maxRounds: 2,
  collectProposedScores: false, ranking: 'high-wins', gameType: 'standard', status: 'completed',
  createdAt: '', updatedAt: new Date(2026, 0, n).toISOString(),
});

const byId = (games: Game[]) => Object.fromEntries(computeSeasonAwards(games, []).map(a => [a.id, a]));

describe('computeSeasonAwards', () => {
  const season = [
    game([player('amy', [30, 30]), player('bo', [10, 10]), player('cy', [5, 5])]),
    game([player('amy', [40, 50]), player('bo', [20, 20]), player('cy', [1, 1])]),
    game([player('amy', [0, 20]), player('bo', [10, 11]), player('cy', [2, 2])], 'Hearts'),
  ];

  it('hands out superlatives', () => {
    const awards = byId(season);
    expect(awards['most-wins']).toMatchObject({ winners: ['amy'], detail: '2 wins' });
    expect(awards['hot-streak']).toMatchObject({ winners: ['amy'], detail: '2 wins in a row' });
    expect(awards['big-round']).toMatchObject({ winners: ['amy'], detail: '50 points in one round of Rummy' });
    expect(awards['nail-biter']).toMatchObject({ winners: ['bo'], detail: 'Won Hearts by 1 point' });
    expect(awards['wooden-spoon']).toMatchObject({ winners: ['cy'], detail: '3 last-place finishes' });
    expect(awards['ever-present'].winners).toEqual(['amy', 'bo', 'cy']);
  });

  it('awards a comeback from last at halfway', () => {
    const comeback = game([player('amy', [0, 50]), player('bo', [20, 0])]);
    expect(byId([comeback]).comeback).toMatchObject({ winners: ['amy'] });
  });

  it('skips awards nobody earned', () => {
    const awards = byId([game([player('amy', [10]), player('bo', [5])])]);
    expect(awards['hot-streak']).toBeUndefined();
    expect(awards['ever-present']).toBeUndefined();
  });

  it('has nothing for an empty season', () => {
    expect(computeSeasonAwards([], [])).toEqual([]);
  });
});
