import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Award, Medal } from 'lucide-react';
import type { Achievement, PlayerRecord } from '../utils/achievements';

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
          <div
            key={a.id}
            title={a.description}
            className={`flex flex-col items-center text-center gap-1 rounded-xl p-3 ${
              a.unlocked ? 'bg-secondary' : 'bg-secondary/40'
            }`}
          >
            <span className={`text-3xl ${a.unlocked ? '' : 'grayscale opacity-40'}`} aria-hidden="true">{a.emoji}</span>
            <p className={`text-sm font-semibold ${a.unlocked ? 'text-foreground' : 'text-muted-foreground'}`}>{a.title}</p>
            <p className="text-[11px] text-muted-foreground leading-tight">{a.description}</p>
            {!a.unlocked && a.progress && a.progress.target > 1 && (
              <div className="w-full mt-1">
                <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary/60"
                    style={{ width: `${(a.progress.current / a.progress.target) * 100}%` }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                  {a.progress.current}/{a.progress.target}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
};
