import { describe, expect, it } from 'vitest';
import type { Game, Player } from '../types/game';
import { computeGameMoments, winOddsTimeline } from './gameMoments';

const player = (id: string, roundScores: number[]): Player => ({
  id, name: id.toUpperCase(), color: '', avatar: '', roundScores, totalScore: roundScores.reduce((a, b) => a + b, 0),
});

const finished = (players: Player[]): Game => ({
  id: 'g1', name: 'Rummy', players, rounds: [], currentRound: players[0].roundScores.length,
  maxRounds: players[0].roundScores.length, collectProposedScores: false, ranking: 'high-wins',
  gameType: 'standard', status: 'completed', createdAt: '', updatedAt: '',
});

const momentsFor = (game: Game) => computeGameMoments(game, winOddsTimeline(game));

describe('computeGameMoments', () => {
  it('spots a comeback from far behind', () => {
    const game = finished([player('a', [5, 5, 5, 5, 200]), player('b', [40, 40, 40, 2, 2])]);
    const comeback = momentsFor(game).find(m => m.kind === 'comeback');
    expect(comeback).toMatchObject({ player: { id: 'a' } });
    // b looked unbeatable at the time.
    expect(momentsFor(game).some(m => m.kind === 'collapse' && m.player.id === 'b')).toBe(true);
  });

  it('calls a game led from start to finish wire to wire', () => {
    const game = finished([player('a', [30, 30, 30, 30]), player('b', [10, 10, 10, 10])]);
    expect(momentsFor(game)).toContainEqual({ kind: 'wire-to-wire', player: game.players[0] });
  });

  it('counts lead changes in a back-and-forth game', () => {
    const game = finished([player('a', [10, 0, 20, 0, 20]), player('b', [0, 20, 0, 20, 0])]);
    expect(momentsFor(game)).toContainEqual({ kind: 'lead-changes', count: 4 });
  });

  it('tells the same story every time', () => {
    const game = finished([player('a', [5, 5, 5, 5, 200]), player('b', [40, 40, 40, 2, 2])]);
    expect(winOddsTimeline(game)).toEqual(winOddsTimeline(game));
  });

  it('has nothing to say about a one-round game', () => {
    expect(momentsFor(finished([player('a', [10]), player('b', [5])]))).toEqual([]);
  });
});
