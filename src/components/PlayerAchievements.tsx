import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Award, Medal } from 'lucide-react';
import type { Achievement, PlayerRecord } from '../utils/achievements';
import { formatDate } from '../utils/formatGameDate';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card';

const RECORD_UNITS: Record<PlayerRecord['id'], string> = {
  'best-game': 'pts',
  'best-round': 'pts',
  'biggest-win': 'pts',
  'biggest-table': 'players',
  'lowest-win': 'pts',
};

export const PlayerRecords: React.FC<{ records: PlayerRecord[] }> = ({ records }) => {
  if (records.length === 0) return null;
  return (
    <motion.div
      className="w-full bg-card rounded-2xl shadow-xl p-6 lg:p-10"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: 0.15 }}
    >
      <h2 className="text-lg font-bold text-card-foreground mb-4 flex items-center gap-2">
        <Medal className="w-4 h-4 text-muted-foreground" />
        Records
      </h2>
      <div className="flex flex-col divide-y divide-border">
        {records.map((record) => (
          <Link
            key={record.id}
            to={`/game/${record.game.id}`}
            className="flex items-center justify-between gap-3 py-2.5 hover:opacity-80 transition-opacity"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{record.label}</p>
              <p className="text-xs text-muted-foreground truncate">{record.game.name}</p>
            </div>
            <p className="text-lg font-bold text-foreground tabular-nums shrink-0">
              {record.value} <span className="text-xs font-normal text-muted-foreground">{RECORD_UNITS[record.id]}</span>
            </p>
          </Link>
        ))}
      </div>
    </motion.div>
  );
};

// Hover cards don't open on touch, so a tap toggles the explanation too.
const AchievementTile: React.FC<{ achievement: Achievement }> = ({ achievement: a }) => {
  const [open, setOpen] = useState(false);
  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={150} closeDelay={100}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`flex flex-col items-center text-center gap-1 rounded-xl p-3 cursor-help transition-colors ${
            a.unlocked ? 'bg-secondary hover:bg-secondary/70' : 'bg-secondary/40 hover:bg-secondary/60'
          }`}
        >
          <span className={`text-3xl ${a.unlocked ? '' : 'grayscale opacity-40'}`} aria-hidden="true">{a.emoji}</span>
          <span className={`text-sm font-semibold ${a.unlocked ? 'text-foreground' : 'text-muted-foreground'}`}>{a.title}</span>
          <span className="text-[11px] text-muted-foreground leading-tight">{a.description}</span>
          {!a.unlocked && a.progress && a.progress.target > 1 && (
            <span className="block w-full mt-1">
              <span className="block h-1 w-full rounded-full bg-muted overflow-hidden">
                <span
                  className="block h-full bg-primary/60"
                  style={{ width: `${(a.progress.current / a.progress.target) * 100}%` }}
                />
              </span>
              <span className="block text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                {a.progress.current}/{a.progress.target}
              </span>
            </span>
          )}
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="top" className="w-64">
        <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <span aria-hidden="true">{a.emoji}</span>
          {a.title}
        </p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{a.explanation}</p>
        <p className={`text-xs font-medium mt-2 ${a.unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
          {a.unlocked
            ? 'Unlocked'
            : a.progress && a.progress.target > 1
              ? `${a.progress.current} of ${a.progress.target} so far`
              : 'Not unlocked yet'}
        </p>
        {a.unlocked && a.unlockedIn && (
          <p className="text-xs text-muted-foreground mt-1">
            Earned in{' '}
            <Link to={`/game/${a.unlockedIn.gameId}`} className="font-medium text-foreground underline underline-offset-2 hover:opacity-80">
              {a.unlockedIn.gameName}
            </Link>
            {' '}&middot; {formatDate(a.unlockedIn.date, 'MMM d, yyyy')}
          </p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
};

export const PlayerAchievements: React.FC<{ achievements: Achievement[] }> = ({ achievements }) => {
  const unlocked = achievements.filter((a) => a.unlocked).length;
  return (
    <motion.div
      className="w-full bg-card rounded-2xl shadow-xl p-6 lg:p-10"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: 0.2 }}
    >
      <h2 className="text-lg font-bold text-card-foreground mb-4 flex items-center gap-2">
        <Award className="w-4 h-4 text-muted-foreground" />
        Achievements ({unlocked}/{achievements.length})
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {achievements.map((a) => (
          <AchievementTile key={a.id} achievement={a} />
        ))}
      </div>
    </motion.div>
  );
};
