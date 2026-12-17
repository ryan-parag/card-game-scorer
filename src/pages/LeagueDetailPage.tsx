import { useEffect, useMemo, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ShieldHalf, Users, CalendarDays, Plus, CircleUserRound,
  Search, Loader, ChevronRight, Crown, UserMinus, Trash2, LogOut, SlidersHorizontal,
  Trophy, Medal, Flame, TrendingUp, Swords, Zap, ArrowDownToLine, Repeat, Gamepad2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabase';
import { getSettings, saveSettings } from '../utils/storage';
import Topbar from '../components/ui/Topbar';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { useLeagues, computeSeasonStatus, INDEFINITE_END_DATE, formatSeasonEndDate } from '../hooks/useLeagues';
import type { LeagueMember, LeagueSeason } from '../hooks/useLeagues';
import { useScoringSystem } from '../hooks/useScoringSystem';
import { MemberAvatarGroup } from '../components/ui/MemberAvatarGroup';
import { PageHero } from '../components/ui/PageHero';
import { ShareCardButton } from '../components/ShareCardButton';
import { Panel } from '../components/ui/Panel';
import { Profile } from '../hooks/useFriends';
import { PlayerAvatar } from '../components/ui/PlayerAvatar';
import { rowToGame } from '../lib/supabase';
import { Game } from '../types/game';
import { computeSeasonStandings, computeLeagueStandings, standingsValue } from '../utils/seasonStandings';
import type { StandingsMode } from '../utils/seasonStandings';
import { computeLeagueStats, computeSeasonChampions } from '../utils/leagueStats';
import type { ScoringSystem } from '../hooks/useScoringSystem';
import { Tooltip, TooltipProvider } from '../components/ui/tooltip';
import { formatDate } from '../utils/formatGameDate';
import HoverShim from '@/components/ui/HoverShim';
import DelayedNumber from '@/components/ui/DelayedNumber';
import { Tag } from '@/components/ui/tag';

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1)
    return (
      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-yellow-100 dark:bg-yellow-900/40 text-yellow-600 dark:text-yellow-400">
        <Trophy className="w-3.5 h-3.5" />
      </span>
    );
  if (rank === 2)
    return (
      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-muted text-muted-foreground">
        <Medal className="w-3.5 h-3.5" />
      </span>
    );
  if (rank === 3)
    return (
      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-500 dark:text-orange-400">
        <Medal className="w-3.5 h-3.5" />
      </span>
    );
  return (
    <span className="flex items-center justify-center w-7 h-7 text-sm font-semibold tabular-nums text-muted-foreground">
      {rank}
    </span>
  );
}

type Tab = 'seasons' | 'standings' | 'members' | 'admin';

export const LeagueDetailPage = () => {
  const { leagueId } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const [isDark, setIsDark] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | undefined>();
  const [tab, setTab] = useState<Tab>('seasons');

  useEffect(() => {
    const settings = getSettings();
    const dark = settings.theme === 'dark';
    setIsDark(dark);
    if (dark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    supabase?.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id));
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    saveSettings({ theme: next ? 'dark' : 'light' });
  };

  const { leagues, loading, addMember, removeMember, deleteSeason, createSeason, deleteLeague, updateLeague, joinLeague } =
    useLeagues(currentUserId);

  const league = leagues.find(l => l.id === leagueId);

  // Someone arriving from an invite link isn't a member yet, so show what
  // they'd be joining instead of "not found". Any signed-in user can read
  // league names and member lists (that's how Discover works).
  const [joinPreview, setJoinPreview] = useState<{ name: string; description: string | null; memberCount: number } | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  useEffect(() => {
    if (loading || league || !leagueId || !currentUserId || !supabase) return;
    let cancelled = false;
    Promise.all([
      supabase.from('leagues').select('name, description').eq('id', leagueId).maybeSingle(),
      supabase.from('league_members').select('id', { count: 'exact', head: true }).eq('league_id', leagueId),
    ]).then(([{ data }, { count }]) => {
      if (cancelled || !data) return;
      setJoinPreview({ name: data.name, description: data.description, memberCount: count ?? 0 });
    });
    return () => { cancelled = true; };
  }, [loading, league, leagueId, currentUserId]);

  const handleJoin = async () => {
    if (!leagueId) return;
    setJoining(true);
    setJoinError('');
    const err = await joinLeague(leagueId);
    if (err) setJoinError(err);
    setJoining(false);
  };
  const isAdmin = league?.members.some(m => m.user_id === currentUserId && m.role === 'admin') ?? false;
  const isMember = league?.members.some(m => m.user_id === currentUserId) ?? false;

  const [showAddMember, setShowAddMember] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<Profile[]>([]);
  const [memberSearching, setMemberSearching] = useState(false);
  const [addingMemberId, setAddingMemberId] = useState<string | null>(null);
  const [addMemberError, setAddMemberError] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = memberQuery.trim();
    if (!trimmed || trimmed.length < 2) { setMemberResults([]); return; }

    debounceRef.current = setTimeout(async () => {
      if (!supabase || !currentUserId) return;
      setMemberSearching(true);
      const { data } = await supabase
        .from('profiles')
        .select('id, email, avatar_url, display_name')
        .or(`display_name.ilike.%${trimmed}%,email.ilike.%${trimmed}%`)
        .neq('id', currentUserId)
        .limit(10);
      setMemberResults(data ?? []);
      setMemberSearching(false);
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [memberQuery, currentUserId]);

  const handleAddMember = async (profile: Profile) => {
    if (!leagueId) return;
    setAddingMemberId(profile.id);
    setAddMemberError('');
    const err = await addMember(leagueId, profile.id);
    if (err) setAddMemberError(err);
    else { setMemberQuery(''); setMemberResults([]); }
    setAddingMemberId(null);
  };

  const handleRemoveMember = async (member: LeagueMember) => {
    const label = member.user_id === currentUserId ? 'leave this league' : `remove ${member.profile.display_name ?? member.profile.email.split('@')[0]}`;
    if (!confirm(`Are you sure you want to ${label}?`)) return;
    await removeMember(member.id);
    if (member.user_id === currentUserId) navigate('/leagues');
  };

  const handleDeleteLeague = async () => {
    if (!leagueId || !confirm('Delete this league? This cannot be undone.')) return;
    await deleteLeague(leagueId);
    navigate('/leagues');
  };

  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTrophyBadge, setEditTrophyBadge] = useState(1);
  const [savingLeague, setSavingLeague] = useState(false);
  const [leagueEditError, setLeagueEditError] = useState('');
  const [leagueEditSaved, setLeagueEditSaved] = useState(false);
  const [leagueEditInitialised, setLeagueEditInitialised] = useState(false);

  useEffect(() => {
    if (league && !leagueEditInitialised) {
      setEditName(league.name);
      setEditDescription(league.description ?? '');
      setEditTrophyBadge(league.trophy_badge ?? 1);
      setLeagueEditInitialised(true);
    }
  }, [league, leagueEditInitialised]);

  const [leagueGames, setLeagueGames] = useState<Game[]>([]);
  const [standingsLoading, setStandingsLoading] = useState(false);

  useEffect(() => {
    if (!supabase || !leagueId) return;
    setStandingsLoading(true);
    supabase
      .from('games')
      .select('*')
      .eq('league_id', leagueId)
      .eq('status', 'completed')
      .then(({ data }) => {
        setLeagueGames((data ?? []).map(rowToGame));
        setStandingsLoading(false);
      });
  }, [leagueId]);

  const { systems: scoringSystems } = useScoringSystem(currentUserId);

  const leagueMembers = league?.members;
  const leagueSeasons = league?.seasons;
  const [standingsMode, setStandingsMode] = useState<StandingsMode>('total');
  const systemForGame = useMemo(() => {
    const bySeason = Object.fromEntries((leagueSeasons ?? []).map(season =>
      [season.id, scoringSystems.find(s => s.id === season.scoring_system_id) ?? null]
    ));
    return (game: Game) => (game.season_id ? bySeason[game.season_id] : null) ?? null;
  }, [leagueSeasons, scoringSystems]);
  const hasScoringSystem = useMemo(
    () => leagueGames.some(g => systemForGame(g) !== null),
    [leagueGames, systemForGame]
  );
  const leagueStandings = useMemo(
    () => leagueMembers ? computeLeagueStandings(leagueGames, leagueMembers, standingsMode, systemForGame) : [],
    [leagueGames, leagueMembers, standingsMode, systemForGame]
  );
  const seasonTitles = useMemo(
    () => leagueMembers && leagueSeasons
      ? computeSeasonChampions(leagueGames, leagueSeasons, leagueMembers,
          season => scoringSystems.find(s => s.id === season.scoring_system_id) ?? null)
      : {},
    [leagueGames, leagueSeasons, leagueMembers, scoringSystems]
  );
  const leagueStats = useMemo(
    () => leagueMembers && leagueSeasons ? computeLeagueStats(leagueGames, leagueSeasons, leagueMembers, seasonTitles) : null,
    [leagueGames, leagueSeasons, leagueMembers, seasonTitles]
  );

  const [showCreateSeason, setShowCreateSeason] = useState(false);
  const [seasonName, setSeasonName] = useState('');
  const [seasonStart, setSeasonStart] = useState('');
  const [seasonEnd, setSeasonEnd] = useState('');
  const [noEndDate, setNoEndDate] = useState(false);
  const [seasonScoringSystemId, setSeasonScoringSystemId] = useState<string>('none');
  const [creatingseason, setCreatingSeason] = useState(false);
  const [seasonError, setSeasonError] = useState('');

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leagueId || !seasonName || !seasonStart) return;
    if (!noEndDate && !seasonEnd) return;
    setCreatingSeason(true);
    setSeasonError('');
    const endDate = noEndDate ? INDEFINITE_END_DATE : seasonEnd;
    const err = await createSeason(
      leagueId, seasonName, seasonStart, endDate,
      seasonScoringSystemId === 'none' ? null : seasonScoringSystemId
    );
    setCreatingSeason(false);
    if (err) { setSeasonError(err); return; }
    setSeasonName(''); setSeasonStart(''); setSeasonEnd(''); setNoEndDate(false);
    setSeasonScoringSystemId('none');
    setShowCreateSeason(false);
  };

  if (loading) {
    return (
      <div className="relative min-h-screen w-full">
        <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate('/leagues')} />
        <div className="min-h-screen bg-gradient-to-br from-background to-secondary flex items-center justify-center">
          <Loader className="w-6 h-6 text-muted-foreground animate-spin" />
        </div>
      </div>
    );
  }

  if (!league) {
    if (joinPreview) {
      return (
        <div className="relative min-h-screen w-full">
          <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate('/leagues')} />
          <div className="min-h-screen bg-gradient-to-br from-background to-secondary flex items-center justify-center px-4">
            <Panel className="w-full max-w-sm text-center">
              <ShieldHalf className="w-8 h-8 mx-auto mb-3 text-indigo-500" aria-hidden />
              <h1 className="text-xl font-bold text-foreground mb-1">Join {joinPreview.name}</h1>
              {joinPreview.description && (
                <p className="text-sm text-muted-foreground mb-2">{joinPreview.description}</p>
              )}
              <p className="text-sm text-muted-foreground mb-5">
                {joinPreview.memberCount} {joinPreview.memberCount === 1 ? 'member' : 'members'} · Track seasons, standings and rivalries together.
              </p>
              {joinError && <p className="text-sm text-red-600 dark:text-red-400 mb-3">{joinError}</p>}
              <div className="flex justify-center gap-2">
                <Button variant="outline" onClick={() => navigate('/leagues')} disabled={joining}>Not now</Button>
                <Button onClick={handleJoin} disabled={joining}>{joining ? 'Joining…' : 'Join league'}</Button>
              </div>
            </Panel>
          </div>
        </div>
      );
    }
    return (
      <div className="relative min-h-screen w-full">
        <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate('/leagues')} />
        <div className="min-h-screen bg-gradient-to-br from-background to-secondary flex items-center justify-center px-4">
          <div className="text-center">
            <h1 className="text-xl font-bold text-foreground mb-2">League not found</h1>
            <p className="text-sm text-muted-foreground mb-4">This league doesn't exist or you're not a member.</p>
            <Button variant="secondary" size="sm" onClick={() => navigate('/leagues')}>Back to leagues</Button>
          </div>
        </div>
      </div>
    );
  }

  const memberAlreadyInLeague = (profileId: string) =>
    league.members.some(m => m.user_id === profileId);

  return (
    <div className="relative min-h-screen w-full">
      <Topbar toggleTheme={toggleTheme} isDark={isDark} onBack={() => navigate('/leagues')} />
      <div className="min-h-screen bg-gradient-to-br from-background to-secondary pt-12 lg:pt-16 px-4 pb-32">
        <div className="w-full max-w-4xl mx-auto mt-16 flex flex-col items-center gap-3">
          <PageHero
            icon={<ShieldHalf className="h-10 w-10" aria-hidden />}
            color="indigo"
            title={league.name}
            subtitle={league.description}
            compact
            fullWidth
            className="mb-0"
            animated={false}
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <MemberAvatarGroup members={league.members} max={5} />
              {isMember && (
                <ShareCardButton
                  request={{ kind: 'league', id: league.id }}
                  title={`Join ${league.name} on ScoreKeeper`}
                  label="Invite"
                />
              )}
            </div>
          </PageHero>

          {leagueStats && leagueStats.gamesPlayed > 0 && (
            <motion.div
              className="w-full flex flex-wrap items-center gap-2"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.03 }}
            >
              {[
                { label: 'Games Played', value: leagueStats.gamesPlayed },
                { label: 'Seasons', value: leagueStats.seasonsPlayed },
                { label: 'Players', value: leagueStats.playerCount },
                { label: 'Total Rounds', value: leagueStats.totalRounds },
                { label: 'Avg # Players', value: leagueStats.avgPlayers > 0 ? leagueStats.avgPlayers.toFixed(1) : '—' },
              ].map(({ label, value }) => (
                <Tag key={label} color="default" size="default">
                  <span className="font-normal opacity-70">{label}:</span> {value}
                </Tag>
              ))}
            </motion.div>
          )}

          <Panel
            border="subtle"
            padding="none"
            delay={0.05}
            className="w-full relative z-10"
          >
            <div className="p-4 pb-0">
              <div className={`grid gap-1.5 bg-muted p-1 rounded-xl shadow-inner border border-black/5 dark:border-white/5 ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}>
                {([
                  { value: 'seasons' as Tab, label: 'Seasons', icon: <CalendarDays className="w-3.5 h-3.5" /> },
                  { value: 'standings' as Tab, label: 'Standings', icon: <Trophy className="w-3.5 h-3.5" /> },
                  { value: 'members' as Tab, label: 'Members', icon: <Users className="w-3.5 h-3.5" /> },
                  ...(isAdmin ? [{ value: 'admin' as Tab, label: 'Admin', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> }] : []),
                ] as { value: Tab; label: string; icon: React.ReactNode }[]).map(({ value, label, icon }) => (
                  <button
                    key={value}
                    onClick={() => setTab(value)}
                    className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-sm transition-all duration-200 ${
                      tab === value
                        ? 'bg-background shadow-sm font-medium text-foreground'
                        : 'bg-transparent hover:bg-black/5 dark:hover:bg-white/5 text-muted-foreground'
                    }`}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                className="p-4 lg:p-6"
              >
                {tab === 'seasons' && (
                  <>
                    {isMember && (
                      <div className="mb-4">
                        <Button size="sm" variant="outline" onClick={() => setShowCreateSeason(v => !v)} className="gap-1.5">
                          <Plus className="w-3.5 h-3.5" />
                          New season
                        </Button>
                      </div>
                    )}
                    <AnimatePresence>
                      {showCreateSeason && (
                        <motion.form
                          onSubmit={handleCreateSeason}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mb-4"
                        >
                          <div className="flex flex-col gap-2 p-3 rounded-xl border border-border bg-secondary/50">
                            <Input
                              placeholder="Season name (e.g. Season 1)"
                              value={seasonName}
                              onChange={e => setSeasonName(e.target.value)}
                              required
                              autoFocus
                              className="!px-3 !py-2 !text-sm"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-xs text-muted-foreground mb-1 block">Start date</label>
                                <DatePicker value={seasonStart} onChange={setSeasonStart} placeholder="Pick start date" />
                              </div>
                              <div>
                                <label className="text-xs text-muted-foreground mb-1 block">End date</label>
                                {noEndDate ? (
                                  <div className="h-9 flex items-center text-sm text-muted-foreground italic">No end date</div>
                                ) : (
                                  <DatePicker value={seasonEnd} onChange={setSeasonEnd} placeholder="Pick end date" min={seasonStart} />
                                )}
                              </div>
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer w-fit">
                              <Checkbox checked={noEndDate} onCheckedChange={v => setNoEndDate(v === true)} />
                              <span className="text-xs text-muted-foreground">No end date</span>
                            </label>
                            <div>
                              <label className="text-xs text-muted-foreground mb-1 block">Scoring system (optional)</label>
                              <Select value={seasonScoringSystemId} onValueChange={setSeasonScoringSystemId}>
                                <SelectTrigger className="!text-sm !h-9">
                                  <SelectValue placeholder="None — use raw score" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">None — use raw score</SelectItem>
                                  {scoringSystems.map(s => (
                                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            {seasonError && <p className="text-xs text-red-500">{seasonError}</p>}
                            <div className="flex gap-2">
                              <Button type="submit" size="sm" variant="secondary" disabled={creatingseason}>
                                {creatingseason ? 'Creating…' : 'Create season'}
                              </Button>
                              <Button type="button" size="sm" variant="outline" onClick={() => setShowCreateSeason(false)}>Cancel</Button>
                            </div>
                          </div>
                        </motion.form>
                      )}
                    </AnimatePresence>
                    {league.seasons.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        <CalendarDays className="w-6 h-6 mx-auto mb-2 opacity-40" />
                        No seasons yet{isMember ? ' — create one above' : ''}
                      </div>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {league.seasons.map(season => (
                          <SeasonRow
                            key={season.id}
                            season={season}
                            status={computeSeasonStatus(season.start_date, season.end_date)}
                            isAdmin={isMember}
                            leagueId={league.id}
                            onDelete={deleteSeason}
                            leagueMembers={league.members}
                            scoringSystem={scoringSystems.find(s => s.id === season.scoring_system_id) ?? null}
                            trophyBadge={league.trophy_badge}
                          />
                        ))}
                      </ul>
                    )}
                  </>
                )}

                {tab === 'standings' && (
                  <TooltipProvider>
                    {standingsLoading ? (
                      <div className="flex justify-center py-8">
                        <Loader className="w-5 h-5 text-muted-foreground animate-spin" />
                      </div>
                    ) : leagueStandings.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        <Trophy className="w-6 h-6 mx-auto mb-2 opacity-40" />
                        No completed games yet
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {hasScoringSystem && (
                          <div className="flex items-center justify-start gap-2 mb-1">
                            <span className="text-xs text-muted-foreground">
                              Rank by:
                            </span>
                            <div className="flex items-center gap-1 bg-muted rounded-lg p-0.5 text-xs shadow-inner border border-black/5 dark:border-white/5">
                              {([
                                { value: 'total',    label: 'Total Score' },
                                { value: 'game-pts', label: 'Game Pts' },
                                { value: 'rank-pts', label: 'Rank Pts' },
                              ] as const).map(({ value, label }) => (
                                <button
                                  key={value}
                                  onClick={() => setStandingsMode(value)}
                                  className={`px-2.5 py-1 rounded-md transition-colors ${standingsMode === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/5'}`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="grid grid-cols-[28px_minmax(0,1fr)_72px_120px] items-center gap-x-2 sm:gap-x-4 px-2 lg:px-3 pb-1">
                          <div />
                          <span className="text-xs text-muted-foreground">Player</span>
                          <span className="text-xs text-muted-foreground text-right">{hasScoringSystem ? 'Score' : 'Pts'}</span>
                          <span className="text-xs text-muted-foreground text-right">1st / Podiums</span>
                        </div>
                        {leagueStandings.map((entry, i) => {
                          const titles = seasonTitles[entry.key] ?? 0;
                          const avgFinish = entry.finishTotal / entry.gamesPlayed;
                          const score = standingsValue(entry, standingsMode);
                          return (
                            <motion.div
                              key={entry.key}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.1, delay: 0.04 * i }}
                              className="grid grid-cols-[28px_minmax(0,1fr)_72px_120px] items-center gap-x-2 sm:gap-x-4 rounded-xl bg-secondary px-2 lg:px-3 py-2.5"
                            >
                              <RankBadge rank={entry.rank} />
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-white text-xs font-medium shrink-0 overflow-hidden"
                                  style={{ backgroundColor: entry.color }}
                                >
                                  {entry.profileAvatarUrl
                                    ? <img src={entry.profileAvatarUrl} alt={entry.displayName} className="w-full h-full object-cover" />
                                    : <PlayerAvatar
                                        player={{ id: '', name: entry.displayName, color: entry.color, avatar: entry.avatar, totalScore: entry.totalScore, roundScores: [] }}
                                        index={i}
                                      />
                                  }
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <p className="font-medium text-foreground truncate text-sm leading-tight">
                                      {entry.userId ? (
                                        <Link to={`/u/${entry.userId}`} className="hover:underline">{entry.displayName}</Link>
                                      ) : entry.displayName}
                                    </p>
                                    {titles > 0 && (
                                      <Tooltip content={`${titles} season title${titles === 1 ? '' : 's'}`}>
                                        <span className="flex items-center gap-0.5 shrink-0 text-xs font-medium text-yellow-700 dark:text-yellow-400 tabular-nums">
                                          <img src={`/images/winner-badge-${league.trophy_badge ?? 1}.svg`} alt="" className="w-4 h-4" />
                                          {titles > 1 && <>&times;{titles}</>}
                                        </span>
                                      </Tooltip>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground leading-tight">
                                    {entry.gamesPlayed} {entry.gamesPlayed === 1 ? 'game' : 'games'} &middot; avg finish {avgFinish.toFixed(1)}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right min-w-0">
                                <p className="text-sm font-semibold tabular-nums text-foreground leading-tight">
                                  <DelayedNumber value={score} initialValue={0} delay={100 + i*100} />
                                </p>
                                <p className="text-muted-foreground text-xs font-normal leading-tight">
                                  Avg.&nbsp;
                                  <DelayedNumber value={Math.round(score / entry.gamesPlayed)} initialValue={0} delay={100 + i*100} />
                                </p>
                              </div>
                              <div className="flex flex-col items-end gap-0.5">
                                <Tooltip content={`${entry.wins} Win${entry.wins === 1 ? '' : 's'} • ${entry.podiums} podium${entry.podiums === 1 ? '' : 's'}`}>
                                  <div className="flex gap-1 items-center">
                                    <Tag color="default" type="link" leadingIcon={<Trophy className="text-yellow-500" />}>
                                      <DelayedNumber delay={0} value={entry.wins} />
                                    </Tag>
                                    <Tag color="default" type="link" leadingIcon={<Medal className="text-amber-500" />}>
                                      <DelayedNumber delay={0} value={entry.podiums} />
                                    </Tag>
                                  </div>
                                </Tooltip>
                                <span className="text-muted-foreground text-xs font-normal">{(entry.podiums / entry.gamesPlayed * 100).toFixed(1)}%</span>
                              </div>
                            </motion.div>
                          );
                        })}
                        <p className="text-xs text-muted-foreground px-3 pt-1">
                          Ranked by {standingsMode === 'rank-pts' ? 'rank points' : standingsMode === 'game-pts' ? 'game points' : 'total score'}, then wins, podiums and average finish.
                        </p>
                      </div>
                    )}
                  </TooltipProvider>
                )}

                {tab === 'members' && (
                  <>
                    {isMember && (
                      <div className="mb-4">
                        <Button size="sm" variant="outline" onClick={() => setShowAddMember(v => !v)} className="gap-1.5">
                          <Plus className="w-3.5 h-3.5" />
                          Add member
                        </Button>
                      </div>
                    )}
                    <AnimatePresence>
                      {showAddMember && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden mb-4"
                        >
                          <div className="p-3 rounded-xl border border-border bg-secondary/50">
                            <div className="flex items-center gap-0">
                              <div className="inline-flex h-full px-1">
                                <Search className="w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                              </div>
                              <Input
                                placeholder="Search by name or email…"
                                value={memberQuery}
                                onChange={e => setMemberQuery(e.target.value)}
                                autoFocus
                                className="!pl-8 !px-3 !py-1.5 !text-sm"
                                autoComplete="off"
                              />
                            </div>
                            {addMemberError && <p className="text-xs text-red-500 mt-1.5">{addMemberError}</p>}
                            {memberSearching && (
                              <div className="flex justify-center py-3">
                                <Loader className="w-4 h-4 animate-spin text-muted-foreground" />
                              </div>
                            )}
                            {!memberSearching && memberResults.length > 0 && (
                              <ul className="mt-2 flex flex-col gap-1">
                                {memberResults.map(p => {
                                  const name = p.display_name ?? p.email.split('@')[0];
                                  const already = memberAlreadyInLeague(p.id);
                                  return (
                                    <li key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 bg-card">
                                      <div className="w-6 h-6 rounded-full bg-muted overflow-hidden flex-shrink-0">
                                        {p.avatar_url
                                          ? <img src={p.avatar_url} className="w-full h-full object-cover" />
                                          : <CircleUserRound className="w-full h-full p-0.5 text-muted-foreground" />}
                                      </div>
                                      <span className="flex-1 text-sm text-foreground truncate">{name}</span>
                                      <Button
                                        size="sm"
                                        variant={already ? 'outline' : 'secondary'}
                                        disabled={already || addingMemberId === p.id}
                                        onClick={() => !already && handleAddMember(p)}
                                        className="text-xs h-6 px-2"
                                      >
                                        {already ? 'Added' : addingMemberId === p.id ? '…' : 'Add'}
                                      </Button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <ul className="flex flex-col gap-2">
                      {league.members.map(member => {
                        const name = member.profile.display_name ?? member.profile.email.split('@')[0];
                        const isMe = member.user_id === currentUserId;
                        return (
                          <li key={member.id} className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-muted overflow-hidden flex-shrink-0">
                              {member.profile.avatar_url
                                ? <img src={member.profile.avatar_url} className="w-full h-full object-cover" />
                                : <CircleUserRound className="w-full h-full p-1 text-muted-foreground" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <Link to={`/u/${member.user_id}`} className="text-sm font-medium text-foreground hover:underline truncate block">
                                {name}{isMe && <span className="text-muted-foreground font-normal ml-1">(you)</span>}
                              </Link>
                              {member.role === 'admin' && (
                                <Tag size="sm" color="warning">
                                  <Crown className="w-3 h-3" /> Admin
                                </Tag>
                              )}
                            </div>
                            {(isMember && !isMe) && (
                              <Button size="sm" variant="outline" onClick={() => handleRemoveMember(member)} className="text-muted-foreground hover:text-red-500 flex-shrink-0">
                                <UserMinus className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {isMe && (
                              <Button size="sm" variant="outline" onClick={() => handleRemoveMember(member)} className="gap-1 text-xs text-muted-foreground flex-shrink-0">
                                <LogOut className="w-3.5 h-3.5" />
                                Leave
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}

                {tab === 'admin' && isAdmin && (
                  <>
                    <form
                      onSubmit={async e => {
                        e.preventDefault();
                        setSavingLeague(true);
                        setLeagueEditError('');
                        setLeagueEditSaved(false);
                        const err = await updateLeague(leagueId!, {
                          name: editName.trim() || league.name,
                          description: editDescription.trim() || null,
                          trophy_badge: editTrophyBadge,
                        });
                        setSavingLeague(false);
                        if (err) { setLeagueEditError(err); }
                        else { setLeagueEditSaved(true); setTimeout(() => setLeagueEditSaved(false), 2500); }
                      }}
                      className="flex flex-col gap-2"
                    >
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">League name</label>
                        <Input
                          placeholder={league.name}
                          value={editName}
                          onChange={e => { setEditName(e.target.value); setLeagueEditSaved(false); }}
                          className="!px-3 !py-2 !text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">Description</label>
                        <Input
                          placeholder={league.description ?? 'Add a description…'}
                          value={editDescription}
                          onChange={e => { setEditDescription(e.target.value); setLeagueEditSaved(false); }}
                          className="!px-3 !py-2 !text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">Trophy badge</label>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                          {[1, 2, 3, 4].map(n => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => { setEditTrophyBadge(n); setLeagueEditSaved(false); }}
                              className={`flex items-center justify-center rounded-xl p-3 border-2 transition-colors ${
                                editTrophyBadge === n
                                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
                                  : 'border-transparent bg-secondary hover:bg-muted'
                              }`}
                            >
                              <img src={`/images/winner-badge-${n}.svg`} alt={`Trophy badge ${n}`} className="w-16 h-16" />
                            </button>
                          ))}
                        </div>
                      </div>
                      {leagueEditError && <p className="text-xs text-red-500">{leagueEditError}</p>}
                      <div className="flex items-center gap-2">
                        <Button type="submit" size="sm" variant="secondary" disabled={savingLeague}>
                          {savingLeague ? 'Saving…' : 'Save changes'}
                        </Button>
                        {leagueEditSaved && <span className="text-xs text-green-600 dark:text-green-400">Saved</span>}
                      </div>
                    </form>
                    <div className="mt-6 pt-4 border-t border-border">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleDeleteLeague}
                        className="gap-1.5 text-red-500 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-900 dark:hover:bg-red-950"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete league
                      </Button>
                    </div>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </Panel>

          {leagueStats && (() => {
            const records = [
              { label: 'Highest score', icon: <Flame className="w-3.5 h-3.5 text-orange-500" />, record: leagueStats.highestScore, format: (v: number) => `${v} pts` },
              { label: 'Biggest win', icon: <TrendingUp className="w-3.5 h-3.5 text-green-500" />, record: leagueStats.biggestMargin, format: (v: number) => `by ${v} pts` },
              { label: 'Most wins in a season', icon: <Trophy className="w-3.5 h-3.5 text-yellow-500" />, record: leagueStats.mostWinsInSeason, format: (v: number) => `${v} win${v === 1 ? '' : 's'}` },
              { label: 'Top rivalry', icon: <Swords className="w-3.5 h-3.5 text-indigo-500" />, record: leagueStats.topRivalry, format: (v: number) => `${v} times`, joiner: ' vs ' },
              { label: 'Best round', icon: <Zap className="w-3.5 h-3.5 text-amber-500" />, record: leagueStats.bestRound, format: (v: number) => `${v} pts` },
              { label: 'Lowest winning score', icon: <ArrowDownToLine className="w-3.5 h-3.5 text-sky-500" />, record: leagueStats.lowestWinningScore, format: (v: number) => `${v} pts` },
              { label: 'Longest win streak', icon: <Repeat className="w-3.5 h-3.5 text-rose-500" />, record: leagueStats.longestWinStreak, format: (v: number) => `${v} in a row` },
              { label: 'Most titles', icon: <Crown className="w-3.5 h-3.5 text-yellow-500" />, record: leagueStats.mostTitles, format: (v: number) => `${v} season${v === 1 ? '' : 's'}` },
              { label: 'Most games played', icon: <Gamepad2 className="w-3.5 h-3.5 text-muted-foreground" />, record: leagueStats.mostGamesPlayed, format: (v: number) => `${v} games` },
            ].filter(r => r.record);
            if (records.length === 0) return null;
            return (
              <Panel border="subtle" padding="none" delay={0.1} className="w-full p-4 lg:p-6">
                <p className="text-sm font-medium text-foreground pb-3">League records</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {records.map(({ label, icon, record, format, joiner }) => {
                    const content = (
                      <>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                          {icon}
                          {label}
                        </div>
                        <p className="text-sm font-semibold text-foreground truncate">
                          {record!.playerNames.join(joiner ?? ', ')}
                          <span className="font-normal text-muted-foreground"> &middot; {format(record!.value)}</span>
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{record!.context}</p>
                      </>
                    );
                    // Records set in a single game link to it.
                    return record!.gameId ? (
                      <Link
                        key={label}
                        to={`/game/${record!.gameId}`}
                        className="rounded-xl bg-secondary px-3 py-2.5 min-w-0 hover:bg-secondary/70 transition-colors"
                      >
                        {content}
                      </Link>
                    ) : (
                      <div key={label} className="rounded-xl bg-secondary px-3 py-2.5 min-w-0">
                        {content}
                      </div>
                    );
                  })}
                </div>
              </Panel>
            );
          })()}
        </div>
      </div>
    </div>
  );
};

function SeasonRow({
  season,
  status,
  isAdmin,
  leagueId,
  onDelete,
  leagueMembers,
  scoringSystem,
  trophyBadge,
}: {
  season: LeagueSeason;
  status: 'upcoming' | 'active' | 'completed';
  isAdmin: boolean;
  leagueId: string;
  onDelete: (id: string) => Promise<string | null>;
  leagueMembers: LeagueMember[];
  scoringSystem: ScoringSystem | null;
  trophyBadge: number;
}) {
  const navigate = useNavigate();
  const [winner, setWinner] = useState<{ color: string; avatar: string; profileAvatarUrl: string | null; displayName: string } | null>(null);
  const statusLabels = { upcoming: 'Upcoming', active: 'Active', completed: 'Ended' };

  useEffect(() => {
    const client = supabase;
    if (!client || status !== 'completed') {
      setWinner(null);
      return;
    }
    let cancelled = false;

    const fetchWinner = async () => {
      const { data } = await client
        .from('games')
        .select('*')
        .eq('season_id', season.id)
        .eq('status', 'completed');

      if (cancelled) return;
      const completed = (data ?? []).map(rowToGame);
      const standings = computeSeasonStandings(completed, leagueMembers, scoringSystem);
      setWinner(standings[0] ?? null);
    };

    fetchWinner();
    return () => { cancelled = true; };
  }, [season.id, status, leagueMembers, scoringSystem]);

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete "${season.name}"? This cannot be undone.`)) return;
    await onDelete(season.id);
  };

  return (
    <li
      onClick={() => navigate(`/leagues/${leagueId}/seasons/${season.id}`)}
      className={`flex items-center gap-3 rounded-xl px-3 py-3 cursor-pointer group transition-colors group relative overflow-hidden ${
        winner
          ? 'bg-gradient-to-r from-yellow-50 via-secondary to-secondary dark:from-yellow-900/20 dark:via-secondary dark:to-secondary hover:from-yellow-100 dark:hover:from-yellow-900/30'
          : 'bg-secondary hover:bg-muted'
      }`}
    >
      <HoverShim/>
      {winner ? (
        <TooltipProvider>
          <Tooltip content={`${winner.displayName} won this season`}>
            <div className="relative z-10 flex-shrink-0 w-10 h-10">
              <div
                className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center overflow-hidden text-white font-bold ring-2 ring-yellow-400 dark:ring-yellow-500 shadow-md shadow-yellow-500/30"
                style={{ backgroundColor: winner.color }}
              >
                {winner.profileAvatarUrl ? (
                  <img src={winner.profileAvatarUrl} alt={winner.displayName} className="w-full h-full object-cover" />
                ) : (
                  <PlayerAvatar
                    player={{
                      id: winner.displayName,
                      name: winner.displayName,
                      color: winner.color,
                      avatar: winner.avatar,
                      totalScore: 0,
                      roundScores: [],
                    }}
                    index={0}
                  />
                )}
              </div>
              <img
                src={`/images/winner-badge-${trophyBadge}.svg`}
                alt=""
                className="absolute -bottom-1.5 -right-1.5 w-5 h-5 drop-shadow"
              />
            </div>
          </Tooltip>
        </TooltipProvider>
      ) : (
        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-muted flex items-center justify-center overflow-hidden">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <p className="text-sm font-medium text-foreground truncate">{season.name}</p>
          <Tag size="sm" color={status === 'active' ? 'success' : status === 'upcoming' ? 'info' : 'secondary'}>
            {statusLabels[status]}
          </Tag>
        </div>
        <p className="text-xs text-muted-foreground">
          {formatDate(season.start_date, 'MMM d, yyyy')} – {formatSeasonEndDate(season.end_date) === 'No end date' ? 'No end date' : formatDate(season.end_date, 'MMM d, yyyy')}
        </p>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        {isAdmin && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleDelete}
            className="text-muted-foreground hover:text-red-500 h-7 w-7 p-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        )}
        <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
      </div>
    </li>
  );
}
