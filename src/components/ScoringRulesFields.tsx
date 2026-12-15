import React from 'react';
import type { ScoringRulesDraft } from '../utils/scoringRules';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';

const digitsOnly = (value: string) => value === '' || /^\d+$/.test(value);

interface ScoringRulesFieldsProps {
  draft: ScoringRulesDraft;
  onChange: (draft: ScoringRulesDraft) => void;
  targetScore?: number;
}

export const ScoringRulesFields: React.FC<ScoringRulesFieldsProps> = ({ draft, onChange, targetScore }) => {
  const update = (changes: Partial<ScoringRulesDraft>) => onChange({ ...draft, ...changes });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <Checkbox
          id="rule-moon"
          checked={draft.moonEnabled}
          onCheckedChange={(checked) => update({ moonEnabled: checked === true })}
          className="mt-0.5"
        />
        <div className="flex-1">
          <label htmlFor="rule-moon" className="text-sm font-medium text-foreground cursor-pointer">
            Shoot the moon
          </label>
          <p className="text-xs text-muted-foreground mt-0.5">
            Scoring exactly this in a round while everyone else scores 0 gives you 0 and everyone else the points instead.
          </p>
          {draft.moonEnabled && (
            <Input
              type="tel"
              value={draft.moonScore}
              onChange={(e) => digitsOnly(e.target.value) && update({ moonScore: e.target.value })}
              placeholder="26"
              aria-label="Moon score"
              className="max-w-[120px] mt-2"
            />
          )}
        </div>
      </div>

      <div className="flex items-start gap-3">
        <Checkbox
          id="rule-reset"
          checked={draft.resetEnabled && targetScore !== undefined}
          disabled={targetScore === undefined}
          onCheckedChange={(checked) => update({ resetEnabled: checked === true })}
          className="mt-0.5"
        />
        <div className="flex-1">
          <label
            htmlFor="rule-reset"
            className={`text-sm font-medium cursor-pointer ${targetScore === undefined ? 'text-muted-foreground' : 'text-foreground'}`}
          >
            Exact target resets your score
          </label>
          <p className="text-xs text-muted-foreground mt-0.5">
            {targetScore === undefined
              ? 'Set a target score to use this rule.'
              : `Landing exactly on ${targetScore} drops your total to this instead of ending the game.`}
          </p>
          {draft.resetEnabled && targetScore !== undefined && (
            <Input
              type="tel"
              value={draft.resetTo}
              onChange={(e) => digitsOnly(e.target.value) && update({ resetTo: e.target.value })}
              placeholder="50"
              aria-label="Reset total"
              className="max-w-[120px] mt-2"
            />
          )}
        </div>
      </div>
    </div>
  );
};
