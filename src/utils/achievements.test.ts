import { describe, expect, it } from 'vitest';
import type { Game, Player } from '../types/game';
import { computeAchievements, computePlayerRecords } from './achievements';

const player = (id: string, roundScores: number[]): Player => ({
  id, name: id, color: '', avatar: '', roundScores, totalScore: roundScores.reduce((a, b) => a + b, 0),
});

let n = 0;
const game = (players: Player[], overrides: Partial<Game> = {}): Game => ({
  id: `g${++n}`, name: 'Rummy', players, rounds: [], currentRound: 1, maxRounds: 3,
  collectProposedScores: false, ranking: 'high-wins', gameType: 'standard', status: 'completed',
  createdAt: '', updatedAt: new Date(2026, 0, n).toISOString(), ...overrides,
});

const unlocked = (games: Game[], seasonTitles = 0) =>
  computeAchievements(games, 'me', seasonTitles).filter(a => a.unlocked).map(a => a.id);

describe('computePlayerRecords', () => {
  it('finds bests across games and links to where they were set', () => {
    const big = game([player('me', [10, 80]), player('x', [5, 5])]);
    const games = [game([player('me', [30, 30]), player('x', [20, 20])]), big];
    const records = Object.fromEntries(computePlayerRecords(games, 'me').map(r => [r.id, r]));
    expect(records['best-game']).toMatchObject({ value: 90, game: big });
    expect(records['best-round'].value).toBe(80);
    expect(records['biggest-win'].value).toBe(80);
  });

  it('keeps low-score games out of score records but counts their wins', () => {
    const games = [game([player('me', [10]), player('x', [40])], { ranking: 'low-wins' })];
    const ids = computePlayerRecords(games, 'me').map(r => r.id);
    expect(ids).not.toContain('best-game');
    expect(ids).toContain('lowest-win');
  });
});

describe('computeAchievements', () => {
  it('tracks progress toward counting achievements', () => {
    const games = [game([player('me', [1]), player('x', [2])])];
    const regular = computeAchievements(games, 'me').find(a => a.id === 'regular');
    expect(regular).toMatchObject({ unlocked: false, progress: { current: 1, target: 10 } });
  });

  it('unlocks win streaks', () => {
    const wins = [1, 2, 3].map(() => game([player('me', [10]), player('x', [5])]));
    expect(unlocked(wins)).toEqual(expect.arrayContaining(['first-win', 'hat-trick']));
    expect(unlocked(wins)).not.toContain('unstoppable');
  });

  it('spots a comeback from last at halfway', () => {
    const games = [game([player('me', [0, 0, 50, 50]), player('x', [20, 20, 0, 0])])];
    expect(unlocked(games)).toContain('comeback-kid');
  });

  it('spots photo finishes and blowouts', () => {
    expect(unlocked([game([player('me', [11]), player('x', [10])])])).toContain('photo-finish');
    expect(unlocked([game([player('me', [30]), player('x', [10])])])).toContain('blowout');
  });

  it('counts moon shots and season titles', () => {
    const moon = game([player('me', [0]), player('x', [26])], {
      ranking: 'low-wins',
      rounds: [{ roundNumber: 1, scores: { me: 26, x: 0 }, completed: true, adjustments: { me: 'shot-moon', x: 'moon-penalty' } }],
    });
    expect(unlocked([moon], 1)).toEqual(expect.arrayContaining(['moonshot', 'champion']));
  });
});
