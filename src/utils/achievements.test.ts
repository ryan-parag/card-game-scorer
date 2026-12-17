import { describe, expect, it } from 'vitest';
import type { Game, Player } from '../types/game';
import { computeAchievements, computePlayerRecords, hasBackToBackTitles } from './achievements';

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
  computeAchievements(games, 'me', { seasonTitles }).filter(a => a.unlocked).map(a => a.id);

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

  it('spots wins from behind in the last round', () => {
    expect(unlocked([game([player('me', [0, 0, 30]), player('x', [10, 10, 0])])])).toContain('buzzer-beater');
    // Already level going into the last round isn't behind.
    expect(unlocked([game([player('me', [10, 10, 5]), player('x', [10, 10, 0])])])).not.toContain('buzzer-beater');
  });

  it('spots leading after every round', () => {
    expect(unlocked([game([player('me', [10, 10, 10]), player('x', [5, 5, 5])])])).toContain('never-behind');
    expect(unlocked([game([player('me', [0, 30, 10]), player('x', [5, 5, 5])])])).not.toContain('never-behind');
  });

  it('counts games against the same opponent', () => {
    const games = Array.from({ length: 10 }, () => game([player('me', [1]), player('x', [2])]));
    expect(unlocked(games)).toContain('rivalry');
    const rivalry = computeAchievements(games.slice(0, 4), 'me').find(a => a.id === 'rivalry');
    expect(rivalry?.progress).toEqual({ current: 4, target: 10 });
  });

  it('counts games kept score for and back-to-back titles', () => {
    expect(computeAchievements([], 'me', { gamesScorekept: 25, backToBackTitles: true })
      .filter(a => a.unlocked).map(a => a.id)).toEqual(['scorekeeper', 'dynasty']);
  });
});

describe('achievement links', () => {
  it('points at the game where each achievement was first earned', () => {
    const loss = game([player('me', [1]), player('x', [9])], { name: 'Loss' });
    const firstWin = game([player('me', [11]), player('x', [10])], { name: 'First' });
    const laterWin = game([player('me', [11]), player('x', [10])], { name: 'Later' });
    const byId = Object.fromEntries(computeAchievements([laterWin, loss, firstWin], 'me').map(a => [a.id, a]));
    expect(byId['first-win'].unlockedIn).toMatchObject({ gameId: firstWin.id, gameName: 'First' });
    expect(byId['photo-finish'].unlockedIn?.gameId).toBe(firstWin.id);
    expect(byId['regular'].unlockedIn).toBeUndefined();
  });

  it('links counting achievements to the game that reached the target', () => {
    const games = Array.from({ length: 12 }, () => game([player('me', [1]), player('x', [2])]));
    const regular = computeAchievements(games, 'me').find(a => a.id === 'regular');
    expect(regular?.unlockedIn?.gameId).toBe(games[9].id);
  });
});

describe('hasBackToBackTitles', () => {
  const seasons = [
    { id: 's1', league_id: 'L', start_date: '2026-01-01' },
    { id: 's3', league_id: 'L', start_date: '2026-07-01' },
    { id: 's2', league_id: 'L', start_date: '2026-04-01' },
    { id: 'o1', league_id: 'M', start_date: '2026-05-01' },
  ];

  it('needs consecutive seasons in the same league', () => {
    expect(hasBackToBackTitles(['s2', 's3'], seasons)).toBe(true);
    expect(hasBackToBackTitles(['s1', 's3'], seasons)).toBe(false);
    expect(hasBackToBackTitles(['s3', 'o1'], seasons)).toBe(false);
  });
});
