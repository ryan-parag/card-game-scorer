import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Trophy, Loader, Medal } from 'lucide-react';
import { timeAgo } from '../utils/formatGameDate';
import { Game } from '../types/game';
import { getGames, getSettings, saveSettings } from '../utils/storage';
import {
  buildNameGroups,
  buildRoundGroups,
  buildLeaderboard,
  periodCutoff,
  GameGroup,
  LeaderboardEntry,
} from '../utils/leaderboard';
import Topbar from '../components/ui/Topbar';
import { PlayerAvatar } from '../components/ui/PlayerAvatar';
import { PageHero } from '../components/ui/PageHero';
import { Panel } from '../components/ui/Panel';
import { useProfileIds } from '../hooks/useProfileIds';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import DelayedNumber from '@/components/ui/DelayedNumber';
import { Tag } from '@/components/ui/tag';

type Period = 'week' | 'month';

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'week', label: 'Last week' },
  { value: 'month', label: 'Last 30 days' },
];

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1)
    return (
      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-yellow-100 dark:bg-yellow-900/40 text-yellow-600 dark:text-yellow-400">
        <Trophy className="w-4 h-4" />
      </span>
    );
  if (rank === 2)
    return (
      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-muted text-muted-foreground">
        <Medal className="w-4 h-4" />
      </span>
    );
  if (rank === 3)
    return (
      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-500 dark:text-orange-400">
        <Medal className="w-4 h-4" />
      </span>
    );
  return (
    <span className="flex items-center justify-center w-8 h-8 text-sm font-semibold tabular-nums text-muted-foreground">
      {rank}
    </span>
  );
}

export const LeaderboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDark, setIsDark] = useState(false);
  const [period, setPeriod] = useState<Period>('month');
  const [selectedNameKey, setSelectedNameKey] = useState<string | null>(null);
  const [selectedRoundKey, setSelectedRoundKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getGames();
      setGames(list);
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
    if (dark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    load();
  }, [load]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    saveSettings({ theme: next ? 'dark' : 'light' });
  };

  const eligibleGames = games.filter(
    (g) =>
      g.status === 'completed' &&
      g.ranking === 'high-wins' &&
      new Date(g.updatedAt) >= periodCutoff(period)
  );
  const nameGroups: GameGroup[] = buildNameGroups(eligibleGames);
  const roundGroups: GameGroup[] = selectedNameKey
    ? buildRoundGroups(eligibleGames, selectedNameKey)
    : [];
  const entries: LeaderboardEntry[] = buildLeaderboard(games, period, selectedNameKey, selectedRoundKey);
  const profileIds = useProfileIds(entries.map(e => e.playerId));

  const prevPeriod = React.useRef(period);
  if (prevPeriod.current !== period) {
    prevPeriod.current = period;
    setSelectedNameKey(null);
    setSelectedRoundKey(null);
  }

  useEffect(() => {
    if (selectedNameKey !== null && !nameGroups.some((g) => g.key === selectedNameKey)) {
      setSelectedNameKey(null);
      setSelectedRoundKey(null);
    }
  }, [nameGroups, selectedNameKey]);

  useEffect(() => {
    if (selectedRoundKey !== null && !roundGroups.some((g) => g.key === selectedRoundKey)) {
      setSelectedRoundKey(null);
    }
  }, [roundGroups, selectedRoundKey]);

  return (
    <div className="relative min-h-screen w-full">
      <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate('/')} />
      <div className="min-h-screen bg-gradient-to-br from-background to-secondary pt-12 lg:pt-16 px-4 pb-32">
        <div className="w-full max-w-4xl mx-auto mt-16 flex flex-col items-center">
          <PageHero
            icon={<Trophy className="h-10 w-10" aria-hidden />}
            color="yellow"
            title="Leaderboard"
            subtitle="Top 10 scores across completed games"
          />

          <Panel
            padding="none"
            className="w-full relative z-10 pt-1 lg:pt-4 pb-4 lg:pb-8 overflow-hidden"
          >
            <div className="w-full p-4 lg:px-8">
              <div className="w-full overflow-hidden grid grid-cols-2 gap-2 bg-muted p-1 rounded-xl shadow-inner border border-black/5 dark:border-white/5">
                {PERIOD_OPTIONS.map(({ value, label }) => (
                  <button
                    key={value}
                    onClick={() => setPeriod(value)}
                    className={`flex flex-col items-center gap-2 p-2 rounded-lg transition-all duration-200 ${
                      period === value
                        ? 'bg-background shadow-sm'
                        : 'bg-transparent hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-4 lg:px-8 mb-6 flex items-start gap-2">
              <Select
                value={selectedNameKey ?? '__all__'}
                onValueChange={(val) => {
                  setSelectedNameKey(val === '__all__' ? null : val);
                  setSelectedRoundKey(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All games" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All games</SelectItem>
                  {nameGroups.map((g) => (
                    <SelectItem key={g.key} value={g.key}>
                      {g.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedNameKey && (
                <Select
                  value={selectedRoundKey ?? '__all__'}
                  onValueChange={(val) => setSelectedRoundKey(val === '__all__' ? null : val)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All rounds" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All rounds</SelectItem>
                    {roundGroups.map((g) => (
                      <SelectItem key={g.key} value={g.key}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {loading ? (
              <div className="text-center flex flex-col items-center py-12">
                <Loader className="w-8 h-8 mb-4 text-muted-foreground animate-spin" />
                <p className="text-muted-foreground text-sm">Loading…</p>
              </div>
            ) : entries.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                No completed games found for this period.
              </div>
            ) : (
              <div className="space-y-2 px-4 lg:px-8">
                {entries.map((entry, i) => (
                  <motion.div
                    key={`${entry.gameId}-${entry.playerName}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, delay: 0.04 * i }}
                    className="flex items-center gap-3 rounded-xl bg-secondary px-3 py-3"
                  >
                    <RankBadge rank={entry.rank} />

                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-medium shrink-0 overflow-hidden"
                      style={{ backgroundColor: entry.playerColor }}
                    >
                      <PlayerAvatar
                        player={{
                          id: '',
                          name: entry.playerName,
                          color: entry.playerColor,
                          avatar: entry.playerAvatar,
                          totalScore: entry.score,
                          roundScores: [],
                        }}
                        index={i}
                        avatarStyle={entry.avatarStyle}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {profileIds.has(entry.playerId) ? (
                          <Link to={`/u/${entry.playerId}`} className="hover:underline">
                            {entry.playerName}
                          </Link>
                        ) : (
                          entry.playerName
                        )}
                      </p>
                      <div className="text-xs text-muted-foreground truncate flex items-center gap-1">
                        <Link
                          to={`/game/${entry.gameId}`}
                          className="transform -translate-y-0.5"
                        >
                          <Tag size="sm" color="secondary" type="link">
                            {entry.gameName}
                          </Tag>
                        </Link>
                        {' \u2022 '}{timeAgo(entry.playedAt)}
                      </div>
                    </div>

                    <span className="tabular-nums font-semibold text-foreground shrink-0">
                      <DelayedNumber initialValue={0} value={entry.score} delay={100 + i*50} />
                    </span>
                  </motion.div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};
