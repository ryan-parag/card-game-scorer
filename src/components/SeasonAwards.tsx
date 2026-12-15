import React from 'react';
import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import type { SeasonAward } from '../utils/seasonAwards';

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;

export const SeasonAwards: React.FC<{ awards: SeasonAward[] }> = ({ awards }) => {
  if (awards.length === 0) return null;
  return (
    <motion.div
      className="w-full bg-card rounded-2xl shadow-xl border border-border p-6"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: 0.06 }}
    >
      <h3 className="text-base font-semibold text-foreground mb-4 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-yellow-500" />
        Season Awards
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {awards.map((award) => (
          <div key={award.id} className="flex items-start gap-3 rounded-xl bg-secondary p-3">
            <span className="text-2xl leading-none mt-0.5" aria-hidden="true">{award.emoji}</span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{award.title}</p>
              <p className="text-sm font-semibold text-foreground">{joinNames(award.winners)}</p>
              <p className="text-xs text-muted-foreground">{award.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
};
