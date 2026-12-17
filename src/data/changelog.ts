export type ChangelogCategory = 'feature' | 'improvement' | 'fix';

export interface ChangelogEntry {
  date: string; // YYYY-MM-DD
  title: string;
  description: string;
  category: ChangelogCategory;
  // Optional filename in src/assets/changelog/, e.g. 'target-scores.png'.
  screenshot?: string;
}

// Newest first. Add an entry here as part of the same change whenever you
// ship a user-facing feature or improvement — see CLAUDE.md.
export const changelogEntries: ChangelogEntry[] = [
  {
    date: '2026-12-17',
    title: 'More achievements, now linked to where you earned them',
    description: 'Five new achievements: Buzzer Beater (win from behind in the final round), Never Behind (lead after every round of a win), Rivalry (10 games against the same person), Scorekeeper (keep score for 25 games) and Dynasty (win back-to-back seasons). Hover over or tap an unlocked achievement to see the game where you first earned it.',
    category: 'feature',
  },
  {
    date: '2026-12-17',
    title: 'More league records',
    description: 'League pages now also track the best single round, lowest winning score, longest win streak, most season titles and most games played. Records set in a single game link straight to it.',
    category: 'improvement',
  },
  {
    date: '2026-12-17',
    title: 'Achievements explain themselves',
    description: 'Hover over an achievement on a profile, or tap it on your phone, to see exactly how to unlock it and how close you are. Moonshot now explains what shooting the moon means and how to turn it on for your games.',
    category: 'improvement',
  },
  {
    date: '2026-12-15',
    title: 'Records and achievements',
    description: 'Profiles now show your personal records, like your best game, best round and biggest win, each linked to the game where you set it. There are also achievements to unlock, from your first win and win streaks to comebacks, photo finishes, shooting the moon and winning a season, with progress toward the ones you haven\'t got yet.',
    category: 'feature',
  },
  {
    date: '2026-12-15',
    title: 'Game moments',
    description: 'Finished games now tell their story: comebacks from long odds, players who let a sure win slip away, the round that swung the game, wire-to-wire wins and back-and-forth battles for the lead, all read from the win odds after each round.',
    category: 'feature',
  },
  {
    date: '2026-12-15',
    title: 'Season awards',
    description: 'When a season ends, its page hands out awards like Most Wins, Hot Streak, Biggest Round, Comeback Kid, Nail-Biter and the Wooden Spoon. They\'re in the season-ended email too.',
    category: 'feature',
  },
  {
    date: '2026-12-15',
    title: 'Game templates',
    description: 'Save any game as a template from its options menu or results, then pick it when you start a new game to fill in the name, rounds, scoring and players in one tap. Templates sync to your account when you\'re signed in.',
    category: 'feature',
  },
  {
    date: '2026-12-15',
    title: 'House rules for lowest-score-wins games',
    description: 'Lowest-score-wins games can now use house rules: shoot the moon (score exactly 26, say, and everyone else gets the points instead), and an exact-target reset that drops your total when you land right on the target. Scores are adjusted automatically when each round ends and marked in the score table.',
    category: 'feature',
  },
  {
    date: '2026-12-15',
    title: 'Target scores for lowest-score-wins games',
    description: 'Games where the lowest score wins can now have a target score too, like playing Hearts to 100. Standings show how many points each player has left, win odds account for the game ending early, and you\'ll get a heads-up once someone reaches the target. If nobody has reached it by the last round, an extra round is added, just like in highest-score-wins games.',
    category: 'feature',
  },
  {
    date: '2026-12-15',
    title: 'Rematches start fresh',
    description: 'A rematch now starts with the number of rounds you originally chose, even if the last game ran long chasing a target score. Rematching a game from a season that has since ended keeps it in the league but no longer adds it to the finished season.',
    category: 'fix',
  },
  {
    date: '2026-12-15',
    title: 'Undo stays put after undoing everything',
    description: 'If you undid every change in a game, reopening it could show the Undo button again. Undo history now stays exactly as you left it.',
    category: 'fix',
  },
  {
    date: '2026-12-15',
    title: 'Season page and chart fixes',
    description: 'The season page no longer says "Ends in in 3 days". Hovering a name in the season progress chart legend now highlights that player\'s line.',
    category: 'fix',
  },
  {
    date: '2026-12-02',
    title: 'Search your game history',
    description: 'Find a past game by searching for its name or any player in it, and filter Game History to show only games in progress or completed ones.',
    category: 'feature',
  },
  {
    date: '2026-12-02',
    title: 'Easier scorekeeping at the table',
    description: "Your screen now stays on while a game is in progress, so it won't lock between rounds. Moving between players, starting the next round and finishing a game give a light tap on phones that support it, and each round in the score table gets a green check once everyone's score is in.",
    category: 'improvement',
  },
  {
    date: '2026-12-02',
    title: 'Tidier rematch names',
    description: 'Playing again with the same players now numbers each rematch, like "Hearts (Rematch 2)" and "Hearts (Rematch 3)", instead of adding another "(Rematch)" to the name every time.',
    category: 'improvement',
  },
  {
    date: '2026-12-02',
    title: 'Rename a season',
    description: "League admins can now change a season's name. Tap Edit on the season page to update it along with the dates and scoring system.",
    category: 'improvement',
  },
  {
    date: '2026-10-28',
    title: 'Pass the live game on to more players',
    description: "Following a game live? Tap Share to bring up the same QR code and link the scorekeeper uses, so you can get the rest of the table watching too. Scorekeepers can now also jump to the live view from the Share live window to see exactly what everyone else sees.",
    category: 'improvement',
  },
  {
    date: '2026-10-17',
    title: 'Friend requests are easier to manage',
    description: "You can now accept or decline a friend request right from the sender's profile, which is where request emails take you, and from Find People search results. New requests show a count on Friends in the menu and on the My Friends tab, with how long ago each one was sent. Removing a friend now asks you to confirm first, and you can cancel a request you sent from that person's profile.",
    category: 'improvement',
  },
  {
    date: '2026-10-16',
    title: 'Email notifications',
    description: "ScoreKeeper now emails you when someone sends or accepts a friend request, when you're added to a league, and when a season starts or ends (with who won). Leagues that played that week also get a Monday digest with results and where the season stands. Choose which emails you get under Settings on your profile, or unsubscribe from any email in one click.",
    category: 'feature',
  },
  {
    date: '2026-10-16',
    title: 'Share cards for seasons, rivalries and your year',
    description: "Share links now unfurl into picture cards in your group chat. Share a season's standings (we'll nudge you when someone takes the lead), your head-to-head record from a friend's profile, or your year so far from your own profile.",
    category: 'feature',
  },
  {
    date: '2026-10-16',
    title: 'Invite friends to your league with a link',
    description: "Tap Invite on a league to share a link with a preview of the league. Friends who open it can join in one tap, and if they need to sign in first, they'll land right back on the invite.",
    category: 'feature',
  },
  {
    date: '2026-10-16',
    title: 'Game result links show their picture',
    description: 'Sharing a finished game now shows the final standings card in the link preview. Previously the preview had no image.',
    category: 'fix',
  },
  {
    date: '2026-10-16',
    title: 'Head-to-head wins show the right way round',
    description: "On someone else's profile, the head-to-head section had your wins and theirs swapped. It now shows your wins under Your Wins.",
    category: 'fix',
  },
  {
    date: '2026-10-16',
    title: 'Claim your scores',
    description: "Played in a game someone else kept score for? Tap \"That's me\" next to your name on the results to add it to your stats, records and profile. We'll also find other games you played with the same group so you can add those in one go. No account yet? You can sign up right from the results and pick up where you left off.",
    category: 'feature',
  },
  {
    date: '2026-10-16',
    title: 'Player profile links show up reliably',
    description: 'Names on game results and the leaderboard now link to players\' profiles even when some players in the game don\'t have an account.',
    category: 'fix',
  },
  {
    date: '2026-10-16',
    title: 'League games are now members-only',
    description: "Games played in a league, including their scores and history, can now only be seen by that league's members. Casual games outside a league are still visible to everyone, and shared result cards still show up in group chats.",
    category: 'improvement',
  },
  {
    date: '2026-10-16',
    title: 'Follow games live',
    description: "Tap Share live during a game to show a QR code everyone at the table can scan. They'll see standings and win odds update on their own phone as scores come in, with no account needed. The scorekeeper can see how many people are watching. Opening a link to a game you can't edit now shows this live view too, so just looking at a game can no longer overwrite the scorekeeper's newest scores.",
    category: 'feature',
  },
  {
    date: '2026-10-15',
    title: 'Keep scoring when your connection drops',
    description: "If the scorekeeper loses signal mid-game, scores are now saved on their device and upload automatically once they're back online, so games no longer get stuck partway through. A badge on the game shows when scores haven't uploaded yet, and you'll get a heads-up before completing a game that hasn't finished uploading.",
    category: 'improvement',
  },
  {
    date: '2026-10-05',
    title: 'Rank league standings your way',
    description: 'League standings can now be ranked by total score, game points or rank points, just like season standings. Rank points are counted using each season\'s own scoring system, and standings show total score by default.',
    category: 'improvement',
  },
  {
    date: '2026-10-05',
    title: 'Cleaner standings on phones',
    description: 'League and season standings now give player names more room on small screens, so names, scores and podium counts no longer run into each other.',
    category: 'improvement',
  },
  {
    date: '2026-10-01',
    title: 'Richer league standings',
    description: "League standings now rank players on results — wins, then podiums, then average finish — instead of adding up points across different games, so low-score-wins games count the right way and tied finishes are shared. Each player shows their wins, podiums, podium rate, average score and season titles, and a new League records section highlights the highest score, biggest win, best season and top rivalry.",
    category: 'improvement',
  },
  {
    date: '2026-09-08',
    title: 'ScoreKeeper is on the App Store',
    description: "You can now download ScoreKeeper for iPhone and iPad from the App Store — look for the new link on the homepage.",
    category: 'feature',
  },
  {
    date: '2026-09-03',
    title: 'Pick your league\'s trophy',
    description: 'League admins can now choose from 4 trophy badge designs in the Admin tab. The pick shows up on season winner rows and on winners\' public profiles.',
    category: 'feature',
  },
  {
    date: '2026-08-31',
    title: 'League history factors into win probability',
    description: "For league games, win odds now also weigh each player's scoring history in that league — so a strong or weak track record shows up in the odds even before Round 1, fading out as the actual game takes over.",
    category: 'improvement',
  },
  {
    date: '2026-08-27',
    title: 'Fixed voice entry mic access on mobile',
    description: "Voice score entry now reliably requests microphone access on mobile browsers, and shows a clearer message if it can't get access instead of silently failing.",
    category: 'fix',
  },
  {
    date: '2026-08-25',
    title: 'Shareable game result cards',
    description: "Completed games now have a Share button that generates a rich preview card with the final standings — perfect for dropping into a group chat.",
    category: 'feature',
  },
  {
    date: '2026-08-25',
    title: 'Voice score entry',
    description: "Tap the mic during a round and say scores out loud, like \"Ryan 15, Amanda 10\" — great for keeping your eyes on the table. You'll get a quick chance to review before it's applied.",
    category: 'feature',
  },
  {
    date: '2026-08-25',
    title: 'Live win probability',
    description: "Score screens now show each player's live odds of winning, updated after every round based on how the game has been trending.",
    category: 'feature',
  },
  {
    date: '2026-08-14',
    title: 'Increase max number of players',
    description: "The number of maximum players in a game has been increased from 10 to 20. This allows larger groups to play together without needing to split into multiple games.",
    category: 'improvement',
  },
  {
    date: '2026-08-12',
    title: 'Smoother rematch button',
    description: "The Restart button now spins while your rematch is being set up, and won't create duplicate games if you tap it more than once.",
    category: 'improvement',
  },
  {
    date: '2026-07-31',
    title: 'Automatic bonus rounds',
    description: "Racing to a target score? If nobody's reached it by the final round, the game now adds another round automatically instead of ending early.",
    category: 'feature',
    screenshot: 'auto-extend-rounds.png',
  },
  {
    date: '2026-07-30',
    title: 'End-game banner',
    description: "When a player crosses the target score, you'll see a banner offering to end the game right then or keep playing.",
    category: 'feature',
    screenshot: 'end-game-banner.png',
  },
  {
    date: '2026-07-29',
    title: 'Target scores',
    description: 'Set an optional target score for any game and watch the standings show exactly how far each player is from winning.',
    category: 'feature',
    screenshot: 'target-scores.png',
  },
  {
    date: '2026-07-29',
    title: 'Tie-aware rankings',
    description: 'Standings now group tied players together and rank everyone else correctly around them.',
    category: 'improvement',
    screenshot: 'tie-aware-rankings.png',
  },
  {
    date: '2026-07-11',
    title: 'Rank movement in summaries',
    description: "Game summaries now show how each player's rank in the season standings moved up or down after the result.",
    category: 'improvement',
    screenshot: 'rank-movement.png',
  },
  {
    date: '2026-07-02',
    title: 'Scorekeeper tracking',
    description: "See who's been keeping score for a game, both while it's in progress and on the final summary.",
    category: 'feature',
    screenshot: 'scorekeeper-tracking.png',
  },
  {
    date: '2026-06-30',
    title: 'Helpful tooltips',
    description: 'Added tooltips across the scoring interface and season pages to explain what everything does.',
    category: 'improvement',
  },
  {
    date: '2026-06-25',
    title: 'Season stats',
    description: 'Season pages now show average scores and podium percentages for every player.',
    category: 'feature',
    screenshot: 'season-stats.png',
  },
  {
    date: '2026-06-22',
    title: 'Season dashboard cards',
    description: "New at-a-glance cards summarize a season's standings and recent activity.",
    category: 'feature',
    screenshot: 'season-dashboard.png',
  },
  {
    date: '2026-05-28',
    title: 'Custom scoring systems',
    description: 'Build custom point tables for ranked finishes and reuse them across games.',
    category: 'feature',
    screenshot: 'custom-scoring-system.png',
  },
  {
    date: '2026-05-11',
    title: 'Public profiles',
    description: 'Every player now has a shareable public profile with their stats and game history.',
    category: 'feature',
    screenshot: 'public-profile.png',
  },
  {
    date: '2026-05-04',
    title: 'Podium tuning',
    description: 'Adjusted how many players show on the podium so it better fits smaller and larger groups.',
    category: 'improvement',
  },
];
