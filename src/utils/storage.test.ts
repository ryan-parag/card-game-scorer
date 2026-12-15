import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Game } from '../types/game';

const remote = new Map<string, Record<string, unknown>>();
let remoteHistory: { game_id: string; action: string; timestamp: string }[] = [];
// Each history write sent to Supabase, to check saves only send what changed.
let historyOps: string[] = [];
let networkUp = true;

// Thenable filter chain for game_history: .eq()/.in() narrow it, awaiting runs it.
const historyQuery = (run: (rows: typeof remoteHistory) => unknown) => {
  const filters: ((row: (typeof remoteHistory)[number]) => boolean)[] = [];
  const query = {
    eq: (col: string, v: unknown) => { filters.push(r => (r as Record<string, unknown>)[col] === v); return query; },
    in: (col: string, vs: unknown[]) => { filters.push(r => vs.includes((r as Record<string, unknown>)[col])); return query; },
    order: () => query,
    then: (resolve: (v: unknown) => void) => {
      if (!networkUp) return resolve({ data: null, error: { message: 'Failed to fetch' } });
      resolve({ data: run(remoteHistory.filter(r => filters.every(f => f(r)))), error: null });
    },
  };
  return query;
};

vi.mock('../lib/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/supabase')>();
  const from = (table: string) => table === 'game_history' ? ({
    select: () => historyQuery(rows => rows),
    delete: () => historyQuery(rows => {
      historyOps.push(`delete ${rows.length}`);
      remoteHistory = remoteHistory.filter(r => !rows.includes(r));
      return null;
    }),
    insert: async (rows: typeof remoteHistory) => {
      if (!networkUp) return { error: { message: 'Failed to fetch' } };
      historyOps.push(`insert ${rows.length}`);
      remoteHistory.push(...rows);
      return { error: null };
    },
  }) : ({
    upsert: async (row: Record<string, unknown>) => {
      if (!networkUp) return { error: { message: 'Failed to fetch' } };
      if (table === 'games') remote.set(row.id as string, row);
      return { error: null };
    },
    select: () => ({
      eq: (_col: string, id: string) => ({
        single: async () => {
          if (!networkUp) return { data: null, error: { message: 'Failed to fetch' } };
          const row = remote.get(id);
          return row ? { data: row, error: null } : { data: null, error: { code: 'PGRST116' } };
        },
      }),
    }),
  });
  return { ...actual, supabase: { from } };
});

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});

const { saveGame, getGame, hasPendingGame, syncPendingChanges, deleteGame, saveGameHistory, getGameHistory } = await import('./storage');

const makeGame = (scores: number[]): Game => ({
  id: 'g1',
  name: 'Test',
  players: [{ id: 'p1', name: 'A', color: '', avatar: '', roundScores: scores, totalScore: scores.reduce((a, b) => a + b, 0) }],
  rounds: [],
  currentRound: scores.length + 1,
  maxRounds: 10,
  collectProposedScores: false,
  ranking: 'high-wins',
  gameType: 'standard',
  status: 'in-progress',
  createdAt: '2026-10-15T00:00:00.000Z',
  updatedAt: '2026-10-15T00:00:00.000Z',
});

describe('offline game sync', () => {
  beforeEach(() => {
    remote.clear();
    store.clear();
    networkUp = true;
  });

  it('keeps failed saves on the device and uploads them on retry', async () => {
    await saveGame(makeGame([5]));
    networkUp = false;
    await saveGame(makeGame([5, 7]));

    expect(hasPendingGame('g1')).toBe(true);
    expect((remote.get('g1')?.players as Game['players'])[0].roundScores).toEqual([5]);

    networkUp = true;
    await syncPendingChanges();

    expect(hasPendingGame('g1')).toBe(false);
    expect((remote.get('g1')?.players as Game['players'])[0].roundScores).toEqual([5, 7]);
  });

  it('loads the unsynced copy instead of the older server copy', async () => {
    await saveGame(makeGame([5]));
    networkUp = false;
    await saveGame(makeGame([5, 7, 9]));
    networkUp = true;

    const loaded = await getGame('g1');
    expect(loaded?.players[0].roundScores).toEqual([5, 7, 9]);
  });

  it('a successful save after a failed one clears the pending copy', async () => {
    networkUp = false;
    await saveGame(makeGame([1]));
    networkUp = true;
    await saveGame(makeGame([1, 2]));

    expect(hasPendingGame('g1')).toBe(false);
    expect((remote.get('g1')?.players as Game['players'])[0].roundScores).toEqual([1, 2]);
  });

  it('does not resurrect a deleted game', async () => {
    networkUp = false;
    await saveGame(makeGame([1]));
    await deleteGame('g1');
    expect(hasPendingGame('g1')).toBe(false);
  });
});

describe('undo history sync', () => {
  const step = (n: number) => ({ action: `step ${n}`, gameState: makeGame([n]), timestamp: `2026-10-15T00:00:0${n}.000Z` });

  beforeEach(async () => {
    store.clear();
    networkUp = true;
    remoteHistory = [];
    // Forget anything this module remembers about g1 between tests.
    await deleteGame('g1');
    historyOps = [];
  });

  it('sends only the new step after the first save', async () => {
    await saveGameHistory('g1', [step(1)]);
    historyOps = [];
    await saveGameHistory('g1', [step(1), step(2)]);

    expect(historyOps).toEqual(['insert 1']);
    expect(remoteHistory.map(r => r.action)).toEqual(['step 1', 'step 2']);
  });

  it('removes just the undone step', async () => {
    await saveGameHistory('g1', [step(1), step(2)]);
    historyOps = [];
    await saveGameHistory('g1', [step(1)]);

    expect(historyOps).toEqual(['delete 1']);
    expect(remoteHistory.map(r => r.action)).toEqual(['step 1']);
  });

  it('clears the stored history when every step is undone', async () => {
    await saveGameHistory('g1', [step(1)]);
    await saveGameHistory('g1', []);

    expect(remoteHistory).toEqual([]);
    expect(await getGameHistory('g1')).toEqual([]);
  });

  it('only uploads the newest history when saves queue up', async () => {
    await Promise.all([
      saveGameHistory('g1', [step(1)]),
      saveGameHistory('g1', [step(1), step(2)]),
      saveGameHistory('g1', [step(1), step(2), step(3)]),
    ]);

    expect(historyOps).toEqual(['delete 0', 'insert 3']);
    expect(remoteHistory.map(r => r.action)).toEqual(['step 1', 'step 2', 'step 3']);
  });

  it('rewrites the whole history after a failed upload', async () => {
    await saveGameHistory('g1', [step(1)]);
    networkUp = false;
    await saveGameHistory('g1', [step(1), step(2)]);
    networkUp = true;
    await syncPendingChanges();

    expect(remoteHistory.map(r => r.action)).toEqual(['step 1', 'step 2']);
  });
});
