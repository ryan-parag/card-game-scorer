import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Heart, Users, CircleUserRound, UserCheck, UserPlus, UserMinus, Clock, Check, ChevronDown, X, Trophy, Medal, Star, Flame, Gamepad2, Percent, Swords } from 'lucide-react';
import { motion } from 'motion/react';
import { supabase } from '../lib/supabase';
import { Profile } from '../hooks/useFriends';
import { useFriends } from '../hooks/useFriends';
import { usePlayerGames } from '../hooks/usePlayerGames';
import { computeCareerStats } from '../utils/playerCareerStats';
import { computeAchievements, computePlayerRecords, hasBackToBackTitles } from '../utils/achievements';
import { PlayerAchievements, PlayerRecords } from '../components/PlayerAchievements';
import { computeHeadToHead } from '../utils/headToHead';
import { computeSeasonStatus } from '../hooks/useLeagues';
import { getSettings, saveSettings } from '../utils/storage';
import Topbar from '../components/ui/Topbar';
import { Button } from '../components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { formatDate } from '../utils/formatGameDate';
import DelayedNumber from '@/components/ui/DelayedNumber';
import { ShareCardButton } from '../components/ShareCardButton';

interface SeasonWin {
  seasonId: string;
  seasonName: string;
  endDate: string;
  leagueId: string;
  leagueName: string;
  trophyBadge: number;
}

export const PublicProfilePage = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const [isDark, setIsDark] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [friendCount, setFriendCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | undefined>();

  useEffect(() => {
    const settings = getSettings();
    const dark = settings.theme === 'dark';
    setIsDark(dark);
    if (dark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');

    supabase?.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id));
  }, []);

  useEffect(() => {
    if (!userId || !supabase) return;

    const fetchProfile = async () => {
      if (!supabase) return;
      setLoading(true);

      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, avatar_url, display_name, created_at')
        .eq('id', userId)
        .single();

      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setProfile(data);

      const { count } = await supabase
        .from('friendships')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'accepted')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);

      setFriendCount(count ?? 0);
      setLoading(false);
    };

    fetchProfile();
  }, [userId]);

  useEffect(() => {
    if (!userId || !supabase) return;

    const fetchGameStats = async () => {
      if (!supabase) return;
      setBackToBackTitles(false);
      const { data: userGames } = await supabase
        .from('games')
        .select('season_id')
        .eq('status', 'completed')
        .filter('players', 'cs', `[{"id":"${userId}"}]`)
        .not('season_id', 'is', null);

      const seasonIds = [...new Set((userGames ?? []).map((g: { season_id: string }) => g.season_id))];
      if (seasonIds.length === 0) return;

      const [{ data: allSeasonGames }, { data: seasons }] = await Promise.all([
        supabase
          .from('games')
          .select('players, ranking, season_id')
          .eq('status', 'completed')
          .in('season_id', seasonIds),
        supabase
          .from('league_seasons')
          .select('id, name, start_date, end_date, scoring_system_id, league_id, league:leagues(id, name, trophy_badge)')
          .in('id', seasonIds),
      ]);

      const seasonInfoMap = Object.fromEntries(
        (seasons ?? []).map((s: any) => {
          const league = Array.isArray(s.league) ? s.league[0] : s.league;
          return [s.id, {
            seasonName: s.name as string,
            endDate: s.end_date as string,
            leagueId: s.league_id as string,
            leagueName: league?.name ?? 'League',
            trophyBadge: league?.trophy_badge ?? 1,
          }];
        })
      );

      const seasonStatusMap = Object.fromEntries(
        (seasons ?? []).map((s: { id: string; start_date: string; end_date: string }) =>
          [s.id, computeSeasonStatus(s.start_date, s.end_date)]
        )
      );

      const scoringSystemIds = [...new Set(
        (seasons ?? [])
          .map((s: { scoring_system_id: string | null }) => s.scoring_system_id)
          .filter(Boolean) as string[]
      )];
      const { data: rules } = scoringSystemIds.length > 0
        ? await supabase
            .from('scoring_system_rules')
            .select('scoring_system_id, rank, points')
            .in('scoring_system_id', scoringSystemIds)
        : { data: [] };

      const seasonScoringMap = Object.fromEntries(
        (seasons ?? []).map((s: { id: string; scoring_system_id: string | null }) => [s.id, s.scoring_system_id])
      );

      const rulesMap: Record<string, Array<{ rank: number; points: number }>> = {};
      for (const rule of rules ?? []) {
        const r = rule as { scoring_system_id: string; rank: number; points: number };
        if (!rulesMap[r.scoring_system_id]) rulesMap[r.scoring_system_id] = [];
        rulesMap[r.scoring_system_id].push({ rank: r.rank, points: r.points });
      }

      const seasonWinDetails: SeasonWin[] = [];
      let podiums = 0;
      let perfectGames = 0;
      let longestZeroStreak = 0;

      for (const seasonId of seasonIds) {
        const seasonGames = (allSeasonGames ?? []).filter((g: { season_id: string }) => g.season_id === seasonId);
        const scoringSystemId = seasonScoringMap[seasonId];
        const scoringRules = scoringSystemId ? (rulesMap[scoringSystemId] ?? []) : [];

        const scoreMap: Record<string, { rawPts: number; champPts: number }> = {};

        for (const game of seasonGames) {
          const players = game.players as Array<{ id: string; totalScore: number; roundScores: number[] }>;
          const sorted = [...players].sort((a, b) =>
            game.ranking === 'low-wins'
              ? (a.totalScore ?? 0) - (b.totalScore ?? 0)
              : (b.totalScore ?? 0) - (a.totalScore ?? 0)
          );
          const gameRank = sorted.findIndex(p => p.id === userId);
          if (gameRank >= 0 && gameRank < 3) podiums++;

          const userPlayer = players.find(p => p.id === userId);
          if (userPlayer) {
            const roundScores = userPlayer.roundScores ?? [];
            const totalRounds = Math.max(...players.map(p => (p.roundScores ?? []).length), 0);
            if (totalRounds > 0 && roundScores.every(s => s !== 0 && s !== undefined && s !== null) && roundScores.length === totalRounds) {
              perfectGames++;
            }
            let streak = 0;
            let best = 0;
            for (let i = 0; i < totalRounds; i++) {
              if (roundScores[i] === 0) { streak++; if (streak > best) best = streak; }
              else streak = 0;
            }
            if (best > longestZeroStreak) longestZeroStreak = best;
          }

          sorted.forEach((player, posIndex) => {
            if (!player.id) return;
            if (!scoreMap[player.id]) scoreMap[player.id] = { rawPts: 0, champPts: 0 };
            scoreMap[player.id].rawPts += player.totalScore ?? 0;
            scoreMap[player.id].champPts += scoringRules.find(r => r.rank === posIndex + 1)?.points ?? 0;
          });
        }

        const ranked = Object.entries(scoreMap).sort(([, a], [, b]) =>
          (b.champPts + b.rawPts) - (a.champPts + a.rawPts)
        );
        const userRank = ranked.findIndex(([id]) => id === userId);
        if (userRank === 0 && seasonInfoMap[seasonId] && seasonStatusMap[seasonId] === 'completed') {
          seasonWinDetails.push({ seasonId, ...seasonInfoMap[seasonId] });
        }
      }

      setGameStats({ podiums, perfectGames, longestZeroStreak });
      setSeasonWins(
        [...seasonWinDetails].sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())
      );

      // Back-to-back titles need every season of the leagues won more than
      // once, including seasons this player sat out.
      const winsByLeague: Record<string, number> = {};
      seasonWinDetails.forEach(w => { winsByLeague[w.leagueId] = (winsByLeague[w.leagueId] ?? 0) + 1; });
      const repeatLeagues = Object.keys(winsByLeague).filter(id => winsByLeague[id] >= 2);
      if (repeatLeagues.length > 0) {
        const { data: leagueSeasons } = await supabase
          .from('league_seasons')
          .select('id, league_id, start_date')
          .in('league_id', repeatLeagues);
        setBackToBackTitles(hasBackToBackTitles(seasonWinDetails.map(w => w.seasonId), leagueSeasons ?? []));
      }
    };

    fetchGameStats();
  }, [userId]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    saveSettings({ theme: next ? 'dark' : 'light' });
  };

  const { relationshipWith, sendRequest, acceptRequest, declineRequest, cancelRequest, removeFriend } = useFriends(currentUserId);
  const isOwnProfile = currentUserId === userId;
  const relationship = userId ? relationshipWith(userId) : { kind: 'none' as const };

  const { games: playerGames } = usePlayerGames(userId);
  const careerStats = useMemo(
    () => (userId ? computeCareerStats(playerGames, userId) : null),
    [playerGames, userId]
  );
  // From the visitor's side: wins are theirs, losses are this player's.
  const headToHead = useMemo(
    () => (currentUserId && userId && currentUserId !== userId
      ? computeHeadToHead(playerGames, currentUserId, userId)
      : null),
    [playerGames, userId, currentUserId]
  );
  const thisYear = new Date().getFullYear();
  const gamesThisYear = useMemo(
    () => playerGames.filter(g => new Date(g.createdAt).getUTCFullYear() === thisYear).length,
    [playerGames, thisYear]
  );

  const [gameStats, setGameStats] = useState({ podiums: 0, perfectGames: 0, longestZeroStreak: 0 });
  const [seasonWins, setSeasonWins] = useState<SeasonWin[]>([]);
  const [backToBackTitles, setBackToBackTitles] = useState(false);
  const [gamesScorekept, setGamesScorekept] = useState(0);

  useEffect(() => {
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase
      .from('games')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed')
      .eq('score_recorded_by', userId)
      .then(({ count }) => { if (!cancelled) setGamesScorekept(count ?? 0); });
    return () => { cancelled = true; };
  }, [userId]);
  const playerRecords = useMemo(
    () => (userId ? computePlayerRecords(playerGames, userId) : []),
    [playerGames, userId]
  );
  const achievements = useMemo(
    () => (userId
      ? computeAchievements(playerGames, userId, { seasonTitles: seasonWins.length, backToBackTitles, gamesScorekept })
      : []),
    [playerGames, userId, seasonWins.length, backToBackTitles, gamesScorekept]
  );
  const [friendActionBusy, setFriendActionBusy] = useState(false);
  const [friendActionError, setFriendActionError] = useState('');

  // friendCountDelta keeps the Friends stat in sync after accepting/removing.
  const runFriendAction = async (action: () => Promise<string | null>, friendCountDelta = 0) => {
    setFriendActionBusy(true);
    setFriendActionError('');
    const error = await action();
    if (error) setFriendActionError(error);
    else if (friendCountDelta) setFriendCount(c => Math.max(0, c + friendCountDelta));
    setFriendActionBusy(false);
  };

  if (loading) {
    return (
      <div className="relative min-h-screen w-full">
        <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate(-1)} />
        <div className="min-h-screen bg-gradient-to-br from-background to-secondary flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-border border-t-foreground rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="relative min-h-screen w-full">
        <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate(-1)} />
        <div className="min-h-screen bg-gradient-to-br from-background to-secondary flex items-center justify-center px-4">
          <div className="text-center">
            <h1 className="text-xl font-bold text-foreground mb-2">Profile not found</h1>
            <p className="text-sm text-muted-foreground">This user doesn't exist or their profile is unavailable.</p>
          </div>
        </div>
      </div>
    );
  }

  const displayName = profile.display_name || profile.email.split('@')[0];

  return (
    <div className="relative min-h-screen w-full">
      <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate(-1)} />
      <div className="min-h-screen bg-gradient-to-br from-background to-secondary pt-12 lg:pt-16 px-4 pb-32">
        <div className="w-full max-w-lg mx-auto mt-16 flex flex-col gap-3">
          <motion.div
            className="w-full bg-card rounded-2xl shadow-xl p-6 lg:p-10"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {/* Avatar + name */}
            <div className="flex flex-col items-center text-center gap-3 mb-8">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-muted flex-shrink-0">
                {profile.avatar_url
                  ? <img src={profile.avatar_url} alt={displayName} className="w-full h-full object-cover" />
                  : <CircleUserRound className="w-full h-full p-3 text-muted-foreground" />
                }
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">{displayName}</h1>
                <div className="flex items-center justify-center gap-1 mt-1 text-muted-foreground text-sm">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Joined {formatDate((profile as any).created_at, 'MMMM yyyy')}</span>
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 justify-center gap-4 mb-8">
              <div className="text-center rounded-lg py-2 bg-secondary">
                <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                  <Medal className="w-6 h-6 text-amber-500" />
                  <p className="text-2xl font-bold text-foreground">
                    <DelayedNumber value={gameStats.podiums} initialValue={0} delay={50} />
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">Podiums</p>
              </div>
              <div className="text-center rounded-lg py-2 bg-secondary">
                <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                  <Star className="w-6 h-6 text-sky-500" />
                  <p className="text-2xl font-bold text-foreground">
                    <DelayedNumber value={gameStats.perfectGames} initialValue={0} delay={100} />
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">Perfect Games</p>
              </div>
              <div className="text-center rounded-lg py-2 bg-secondary">
                <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                  <Flame className="w-6 h-6 text-orange-500" />
                  <p className="text-2xl font-bold text-foreground">
                    <DelayedNumber value={gameStats.longestZeroStreak} initialValue={0} delay={150} />
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">Longest Zero Streak</p>
              </div>
              <div className="text-center rounded-lg py-2 bg-secondary">
                <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                  <Users className="w-6 h-6 text-lime-500" />
                  <p className="text-2xl font-bold text-foreground">
                    <DelayedNumber value={friendCount} initialValue={0} delay={200} />
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">Friends</p>
              </div>
            </div>

            {isOwnProfile && gamesThisYear > 0 && (
              <div className="flex justify-center">
                <ShareCardButton
                  request={{ kind: 'wrapped', extra: String(thisYear) }}
                  title={`My ${thisYear} on ScoreKeeper`}
                  label={`Share my ${thisYear}`}
                />
              </div>
            )}

            {/* Friend actions */}
            {!isOwnProfile && currentUserId && (
              <div className="flex flex-col items-center gap-2">
                {relationship.kind === 'incoming' ? (
                  <div className="w-full flex flex-col items-center gap-3 rounded-xl bg-secondary px-4 py-3">
                    <p className="text-sm text-foreground">
                      <span className="font-medium">{displayName}</span> sent you a friend request
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={friendActionBusy}
                        onClick={() => runFriendAction(() => declineRequest(relationship.friendship.id))}
                      >
                        Decline
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        disabled={friendActionBusy}
                        onClick={() => runFriendAction(() => acceptRequest(relationship.friendship.id), 1)}
                        className="gap-2"
                      >
                        <Check className="w-4 h-4" />
                        Accept
                      </Button>
                    </div>
                  </div>
                ) : relationship.kind === 'friend' ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="secondary" size="sm" disabled={friendActionBusy} className="gap-2">
                        <UserCheck className="w-4 h-4" />
                        Friends
                        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center">
                      <DropdownMenuItem
                        destructive
                        onSelect={() => {
                          if (window.confirm(`Remove ${displayName} from your friends?`)) {
                            runFriendAction(() => removeFriend(relationship.friendship.id), -1);
                          }
                        }}
                      >
                        <UserMinus className="w-4 h-4" />
                        Remove friend
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : relationship.kind === 'outgoing' ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" disabled={friendActionBusy} className="gap-2">
                        <Clock className="w-4 h-4" />
                        Request sent
                        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center">
                      <DropdownMenuItem onSelect={() => runFriendAction(() => cancelRequest(relationship.friendship.id))}>
                        <X className="w-4 h-4" />
                        Cancel request
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={friendActionBusy}
                    onClick={() => runFriendAction(() => sendRequest(profile.email))}
                    className="gap-2"
                  >
                    <UserPlus className="w-4 h-4" />
                    {friendActionBusy ? 'Sending…' : 'Add Friend'}
                  </Button>
                )}
                {friendActionError && <p className="text-sm text-red-500">{friendActionError}</p>}
              </div>
            )}

            {isOwnProfile && (
              <div className="flex justify-center">
                <Button variant="outline" size="sm" onClick={() => navigate('/profile')}>
                  Edit profile
                </Button>
              </div>
            )}
          </motion.div>

          {seasonWins.length > 0 && (
            <motion.div
              className="w-full bg-card rounded-2xl shadow-xl p-6 lg:p-10"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.05 }}
            >
              <h2 className="text-lg font-bold text-card-foreground mb-4 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-yellow-500" />
                Season Wins ({seasonWins.length})
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {seasonWins.map((win) => (
                  <Link
                    key={win.seasonId}
                    to={`/leagues/${win.leagueId}/seasons/${win.seasonId}`}
                    className="flex flex-col items-center text-center gap-2 rounded-xl bg-secondary p-3 hover:bg-secondary/70 transition-colors"
                  >
                    <img src={`/images/winner-badge-${win.trophyBadge}.svg`} alt="Winner badge" className="w-14 h-14" />
                    <div className="w-full overflow-hidden">
                      <p className="text-sm font-semibold text-foreground truncate">{win.seasonName}</p>
                      <p className="text-xs text-muted-foreground truncate">{win.leagueName}</p>
                      <p className="text-[11px] text-muted-foreground/70">{formatDate(win.endDate, 'MMM yyyy')}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </motion.div>
          )}

          {careerStats && careerStats.gamesPlayed > 0 && (
            <motion.div
              className="w-full bg-card rounded-2xl shadow-xl p-6 lg:p-10"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.1 }}
            >
              <h2 className="text-lg font-bold text-card-foreground mb-4">Career</h2>
              {careerStats.currentWinStreak >= 2 && (
                <div className="flex items-center gap-1.5 mb-4 text-sm font-medium text-orange-500">
                  <Flame className="w-4 h-4" />
                  <span>{careerStats.currentWinStreak}-game win streak</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center rounded-lg py-2 bg-secondary">
                  <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                    <Gamepad2 className="w-6 h-6 text-muted-foreground" />
                    <p className="text-2xl font-bold text-foreground">
                      <DelayedNumber value={careerStats.gamesPlayed} initialValue={0} delay={0} />
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">Games Played</p>
                </div>
                <div className="text-center rounded-lg py-2 bg-secondary">
                  <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                    <Percent className="w-6 h-6 text-emerald-500" />
                    <p className="text-2xl font-bold text-foreground">
                      <DelayedNumber value={Math.round(careerStats.winRate * 100)} initialValue={0} delay={50} />
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">Win Rate</p>
                </div>
                <div className="text-center rounded-lg py-2 bg-secondary">
                  <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                    <Flame className="w-6 h-6 text-orange-500" />
                    <p className="text-2xl font-bold text-foreground">
                      <DelayedNumber value={careerStats.longestWinStreak} initialValue={0} delay={100} />
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">Best Win Streak</p>
                </div>
                <div className="text-center rounded-lg py-2 bg-secondary flex flex-col items-center justify-center">
                  <div className="flex flex-col items-center justify-center gap-1 mb-0.5">
                    <Heart className="w-6 h-6 text-indigo-500" />
                    <p className="text-2xl font-bold text-foreground">
                      {careerStats.favoriteGame ?? '—'}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">Favorite Game</p>
                </div>
              </div>
            </motion.div>
          )}

          {userId && playerGames.length > 0 && (
            <>
              <PlayerRecords records={playerRecords} />
              <PlayerAchievements achievements={achievements} />
            </>
          )}

          {headToHead && headToHead.gamesPlayed > 0 && (
            <motion.div
              className="w-full bg-card rounded-2xl shadow-xl p-6 lg:p-10"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.2 }}
            >
              <h2 className="text-lg font-bold text-card-foreground mb-4 flex items-center gap-2">
                <Swords className="w-4 h-4 text-muted-foreground" />
                Head-to-Head
              </h2>
              <div className="flex items-center justify-center gap-6">
                <div className="text-center">
                  <p className="text-3xl font-bold text-foreground">
                    <DelayedNumber value={headToHead.wins} initialValue={0} delay={0} />
                  </p>
                  <p className="text-xs text-muted-foreground">Your Wins</p>
                </div>
                {headToHead.ties > 0 && (
                  <div className="text-center">
                    <p className="text-3xl font-bold text-muted-foreground">
                      <DelayedNumber value={headToHead.ties} initialValue={0} delay={50} />
                    </p>
                    <p className="text-xs text-muted-foreground">Ties</p>
                  </div>
                )}
                <div className="text-center">
                  <p className="text-3xl font-bold text-foreground">
                    <DelayedNumber value={headToHead.losses} initialValue={0} delay={100} />
                  </p>
                  <p className="text-xs text-muted-foreground">{displayName}'s Wins</p>
                </div>
              </div>
              <p className="text-center text-xs text-muted-foreground mt-4">
                Across {headToHead.gamesPlayed} shared {headToHead.gamesPlayed === 1 ? 'game' : 'games'}
              </p>
              <div className="flex justify-center mt-4">
                <ShareCardButton
                  request={{ kind: 'rivalry', extra: userId! }}
                  title={`Me vs ${displayName} on ScoreKeeper`}
                  label="Share rivalry"
                />
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
