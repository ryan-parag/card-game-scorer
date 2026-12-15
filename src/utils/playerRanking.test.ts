import { describe, expect, it } from 'vitest';
import type { Player } from '../types/game';
import { playersAtTarget } from './playerRanking';

const player = (id: string, totalScore: number): Player => ({
  id, name: id, color: '', avatar: '', totalScore, roundScores: [totalScore],
});

describe('playersAtTarget', () => {
  it('finds everyone at or past the target, whichever way the game is ranked', () => {
    const players = [player('a', 99), player('b', 100), player('c', 120)];
    expect(playersAtTarget({ players, targetScore: 100 }).map(p => p.id)).toEqual(['b', 'c']);
  });

  it('is empty when the game has no target', () => {
    expect(playersAtTarget({ players: [player('a', 500)], targetScore: undefined })).toEqual([]);
  });
});
