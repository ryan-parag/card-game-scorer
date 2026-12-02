import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, CircleDashed, Check, History, Loader, Search, X } from 'lucide-react';
import { Game } from '../types/game';
import { getGames, getSettings, saveSettings } from '../utils/storage';
import { formatGameDate } from '../utils/formatGameDate';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import Topbar from '../components/ui/Topbar';
import { PlayerAvatar } from '../components/ui/PlayerAvatar';
import { PageHero } from '../components/ui/PageHero';
import { Panel } from '../components/ui/Panel';
import HoverShim from '@/components/ui/HoverShim';

const PAGE_SIZE = 10;

type StatusFilter = 'all' | 'in-progress' | 'completed';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

const parseStatusFilter = (value: string | null): StatusFilter =>
  value === 'in-progress' || value === 'completed' ? value : 'all';

// Matches the game name or any player name, case-insensitively.
const matchesQuery = (game: Game, query: string) => {
  if (!query) return true;
  const q = query.toLowerCase();
  return game.name.toLowerCase().includes(q)
    || game.players.some((p) => p.name.toLowerCase().includes(q));
};

export const GameHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDark, setIsDark] = useState(false);

  const pageFromUrl = parseInt(searchParams.get('page') || '1', 10);
  const [page, setPageState] = useState(Math.max(1, pageFromUrl));
  const [query, setQueryState] = useState(searchParams.get('q') ?? '');
  const [status, setStatusState] = useState<StatusFilter>(parseStatusFilter(searchParams.get('status')));

  const syncParams = (next: { page: number; q: string; status: StatusFilter }) => {
    const params: Record<string, string> = {};
    if (next.page > 1) params.page = next.page.toString();
    if (next.q) params.q = next.q;
    if (next.status !== 'all') params.status = next.status;
    setSearchParams(params, { replace: true });
  };

  const setPage = (newPage: number | ((p: number) => number)) => {
    const resolvedPage = Math.max(1, typeof newPage === 'function' ? newPage(page) : newPage);
    setPageState(resolvedPage);
    syncParams({ page: resolvedPage, q: query, status });
  };

  const setQuery = (q: string) => {
    setQueryState(q);
    setPageState(1);
    syncParams({ page: 1, q, status });
  };

  const setStatus = (next: StatusFilter) => {
    setStatusState(next);
    setPageState(1);
    syncParams({ page: 1, q: query, status: next });
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getGames();
      setGames(
        list.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        )
      );
    } catch (e) {
      console.error(e);
      setGames([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const settings = getSettings();
    const dark = settings.theme === 'dark';
    setIsDark(dark);
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    load();
  }, [load]);

  const trimmedQuery = query.trim();
  const filteredGames = useMemo(
    () => games.filter((g) => (status === 'all' || g.status === status) && matchesQuery(g, trimmedQuery)),
    [games, status, trimmedQuery]
  );
  const isFiltering = status !== 'all' || trimmedQuery !== '';

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageGames = filteredGames.slice(start, start + PAGE_SIZE);

  useEffect(() => {
    if (!loading && page > totalPages) {
      setPage(totalPages);
    }
  }, [filteredGames.length, loading]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveSettings({ theme: next ? 'dark' : 'light' });
  };

  const openGame = (game: Game) => {
    navigate(`/game/${game.id}`);
  };

  return (
    <div className="relative min-h-screen w-full">
      <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate('/')} />
      <div className="min-h-screen bg-gradient-to-br from-background to-secondary pt-12 lg:pt-16 px-4 pb-32">
        <div className="w-full max-w-4xl mx-auto mt-16 flex flex-col items-center">
          <PageHero
            icon={<History className="h-10 w-10" aria-hidden />}
            title="Game history"
            subtitle="All saved games, newest first"
          />

          <Panel className="w-full relative z-10">
            {loading ? (
              <div className="text-center flex flex-col items-center py-12">
                <Loader className="w-8 h-8 mb-4 text-muted-foreground animate-spin" />
                <p className="text-muted-foreground text-sm">Loading games…</p>
              </div>
            ) : games.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                No games yet. Start one from the home screen.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row gap-3 mb-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden />
                    <Input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search games or players"
                      aria-label="Search games or players"
                      className="pl-9 pr-9 py-2 lg:py-2 lg:px-9 text-base lg:text-base [&::-webkit-search-cancel-button]:appearance-none"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="inline-flex shrink-0 self-start sm:self-auto rounded-lg border border-input overflow-hidden" role="group" aria-label="Filter by status">
                    {STATUS_FILTERS.map(({ value, label }, i) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setStatus(value)}
                        aria-pressed={status === value}
                        className={`px-3 py-2 text-sm transition-colors ${i > 0 ? 'border-l border-input' : ''} ${
                          status === value
                            ? 'bg-foreground text-background font-medium'
                            : 'bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredGames.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <p>No games match {trimmedQuery ? <>“<span className="text-foreground">{trimmedQuery}</span>”</> : 'this filter'}.</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={() => { setQueryState(''); setStatusState('all'); setPageState(1); syncParams({ page: 1, q: '', status: 'all' }); }}
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : (
                <>
                <div className="space-y-2 mb-6">
                  {pageGames.map((game, i) => (
                    <motion.div
                      key={game.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.12, delay: 0.04 * i }}
                    >
                      <Button
                        type="button"
                        onClick={() => openGame(game)}
                        variant="ghost"
                        className="overflow-hidden relative w-full text-left bg-secondary hover:bg-muted h-auto py-4 px-3 lg:px-4 group"
                      >
                        <HoverShim/>
                        <div className="flex items-center justify-between w-full">
                          <div
                            className={`absolute top-0 left-0 lg:relative lg:top-auto lg:left-auto w-5 h-5 lg:w-8 lg:h-8 inline-flex items-center justify-center lg:rounded-full rounded-none rounded-br-md ${
                              game.status === 'completed'
                                ? 'bg-green-600/10'
                                : 'bg-blue-600/10'
                            }`}
                          >
                            {game.status === 'completed' ? (
                              <Check className="w-4 lg:w-5 h-4 lg:h-5 text-green-600 dark:text-green-400" />
                            ) : (
                              <CircleDashed className="w-4 lg:w-5 h-4 lg:h-5 text-blue-600 dark:text-blue-400" />
                            )}
                          </div>
                          <div className="flex-1 w-full pl-2 lg:pl-3 min-w-0">
                            <h3 className="font-medium text-foreground truncate">
                              {game.name}
                            </h3>
                            <p className="text-sm text-muted-foreground truncate">
                              {game.players.length} players •{' '}
                              {game.status === 'completed' ? (
                                <span className="text-muted-foreground">
                                  {game.maxRounds} rounds
                                </span>
                              ) : (
                                <span>
                                  Round {game.currentRound}/{game.maxRounds}
                                </span>
                              )}
                              &nbsp;• {formatGameDate(game.updatedAt)}
                            </p>
                          </div>
                          <div className="hidden sm:flex -space-x-2 shrink-0">
                            {game.players.slice(0, 2).map((player, j) => (
                              <div
                                key={player.id}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-medium border-2 border-background overflow-hidden"
                                style={{ backgroundColor: player.color }}
                              >
                                <PlayerAvatar
                                  player={player}
                                  index={j}
                                  avatarStyle={game.avatarStyle}
                                />
                              </div>
                            ))}
                            {game.players.length > 2 && (
                              <div className="w-8 h-8 bg-muted-foreground rounded-full flex items-center justify-center text-white text-xs font-medium border-2 border-background">
                                +{game.players.length - 2}
                              </div>
                            )}
                          </div>
                        </div>
                      </Button>
                    </motion.div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-border">
                  <p className="text-sm text-muted-foreground order-2 sm:order-1">
                    Showing{' '}
                    <span className="font-medium text-foreground">
                      {start + 1}–{Math.min(start + PAGE_SIZE, filteredGames.length)}
                    </span>{' '}
                    of <span className="font-medium">{filteredGames.length}</span>
                    {isFiltering && <> (filtered from {games.length})</>}
                  </p>
                  <div className="flex items-center gap-2 order-1 sm:order-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="gap-1"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Previous
                    </Button>
                    <span className="text-sm text-muted-foreground tabular-nums px-2">
                      {safePage} / {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="gap-1"
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                </>
                )}
              </>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};
