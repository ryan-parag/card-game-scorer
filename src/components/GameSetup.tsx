import React, { useState } from 'react';
import { Game } from '../types/game';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Panel } from './ui/Panel';
import { motion, AnimatePresence } from 'motion/react';
import { BookMarked, ShieldHalf, X } from 'lucide-react';
import type { GameTemplate } from '../utils/gameTemplates';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { FixedActionBar, FixedActionButton } from './ui/FixedActionBar';
import { ScoringRulesFields } from './ScoringRulesFields';
import { draftFromRules, rulesFromDraft } from '../utils/scoringRules';

export interface AvailableLeague {
  id: string;
  name: string;
  seasons: { id: string; name: string; start_date: string; end_date: string }[];
}

interface GameSetupProps {
  onBack: () => void;
  onNext: (gameConfig: Partial<Game>) => void;
  isDark: boolean;
  availableLeagues?: AvailableLeague[];
  initialLeagueId?: string;
  initialSeasonId?: string;
  templates?: GameTemplate[];
  selectedTemplateId?: string | null;
  onSelectTemplate?: (template: GameTemplate | null) => void;
  onDeleteTemplate?: (template: GameTemplate) => void;
}

export const GameSetup: React.FC<GameSetupProps> = ({
  onBack: _onBack, onNext, availableLeagues, initialLeagueId, initialSeasonId,
  templates = [], selectedTemplateId = null, onSelectTemplate, onDeleteTemplate,
}) => {
  const [gameName, setGameName] = useState('');
  const [maxRounds, setMaxRounds] = useState(3);
  const [showMoreRounds, setShowMoreRounds] = useState(false);
  const [collectProposedScores, setCollectProposedScores] = useState(false);
  const [ranking, setRanking] = useState<Game['ranking']>('high-wins');
  const [targetScore, setTargetScoreInput] = useState<string>('');
  const [rulesDraft, setRulesDraft] = useState(() => draftFromRules(undefined));
  const [gameType, setGameType] = useState<'standard' | 'custom'>('standard');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(initialLeagueId ?? '');
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(initialSeasonId ?? '');

  const selectedLeague = availableLeagues?.find(l => l.id === selectedLeagueId);

  // Fills in the form from a template; its players are used on the next step.
  const applyTemplate = (template: GameTemplate) => {
    const { config } = template;
    setGameName(config.gameName);
    setMaxRounds(config.maxRounds);
    setShowMoreRounds(config.maxRounds > 10);
    setCollectProposedScores(config.collectProposedScores);
    setRanking(config.ranking);
    setTargetScoreInput(config.targetScore?.toString() ?? '');
    setRulesDraft(draftFromRules(config.scoringRules));
    onSelectTemplate?.(template);
  };

  const handleLeagueChange = (val: string) => {
    setSelectedLeagueId(val === '__none__' ? '' : val);
    setSelectedSeasonId('');
  };

  const handleNext = () => {
    if (!gameName.trim()) return;

    const parsedTargetScore = targetScore.trim() === '' ? undefined : Math.max(1, parseInt(targetScore, 10));
    const scoringRules = ranking === 'low-wins'
      ? rulesFromDraft(rulesDraft, parsedTargetScore !== undefined)
      : undefined;

    onNext({
      name: gameName,
      maxRounds,
      collectProposedScores,
      ranking,
      targetScore: parsedTargetScore,
      scoringRules,
      gameType,
      status: 'setup',
      league_id: selectedLeagueId || null,
      season_id: selectedSeasonId || null,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-secondary p-4 pb-32">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8 mt-20 md:mt-14 lg:mt-3">
          <h1 className="text-2xl lg:text-3xl font-bold text-foreground">
            Game Setup
          </h1>
        </div>

        <Panel className="relative">
          <div className="space-y-8">
            {templates.length > 0 && (
              <div>
                <label className="flex items-center gap-2 text-lg font-medium text-foreground mb-3">
                  <BookMarked className="w-5 h-5 text-muted-foreground" />
                  Templates
                </label>
                <div className="flex flex-wrap gap-2">
                  {templates.map((template) => {
                    const selected = template.id === selectedTemplateId;
                    return (
                      <div
                        key={template.id}
                        className={`inline-flex items-center rounded-lg border text-sm transition ${
                          selected ? 'bg-primary text-primary-foreground border-primary' : 'border-input text-foreground hover:bg-muted'
                        }`}
                      >
                        <button
                          onClick={() => (selected ? onSelectTemplate?.(null) : applyTemplate(template))}
                          className="pl-3 pr-1 py-1.5 text-left"
                          title={`${template.config.players.length} players · ${template.config.maxRounds} rounds`}
                        >
                          <span className="font-medium">{template.name}</span>
                          <span className={`ml-1.5 text-xs ${selected ? 'opacity-80' : 'text-muted-foreground'}`}>
                            {template.config.players.length}p
                          </span>
                        </button>
                        {onDeleteTemplate && (
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete the "${template.name}" template?`)) {
                                if (selected) onSelectTemplate?.(null);
                                onDeleteTemplate(template);
                              }
                            }}
                            className={`px-1.5 py-1.5 rounded-r-lg ${selected ? 'hover:bg-white/10' : 'text-muted-foreground hover:text-foreground'}`}
                            aria-label={`Delete ${template.name} template`}
                            title="Delete template"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-sm text-muted-foreground mt-2">
                  {selectedTemplateId
                    ? "Settings filled in from the template. You'll start with its players on the next step."
                    : 'Start from a saved setup, players included.'}
                </p>
              </div>
            )}

            <motion.div
              className="relative"
              initial={{ opacity: 0, bottom: '-8px' }}
              animate={{ opacity: 1, bottom: 0 }}
              exit={{ opacity: 0, bottom: '-8px' }}
              transition={{ duration: 0.24, delay: 0.2, type: "spring", stiffness: 180 }}
            >
              <label className="block text-lg font-medium text-foreground mb-3">
                Game Name
              </label>
              <Input
                type="text"
                value={gameName}
                onChange={(e) => setGameName(e.target.value)}
                placeholder="Enter game name (e.g., Hearts, Spades, Rummy)"
              />
              <div className="flex-wrap items-center gap-x-1 gap-y-1 pt-1 text-sm flex">
                <span className="text-muted-foreground hidden lg:inline-block">Common games:</span>
                {['Uno Golf', 'Rummy', 'Spades', 'Screw the Dealer'].map((gameName) => (
                  <button
                    key={gameName}
                    onClick={() => setGameName(gameName)}
                    className="transition ml-1 text-sm px-2 py-0.5 rounded-md bg-transparent border border-input text-muted-foreground hover:bg-muted hover:text-foreground transform active:scale-[97%] active:shadow-inner"
                  >
                    {gameName}
                  </button>
                ))}
              </div>
            </motion.div>

            <div>
              <label className="block text-lg font-medium text-foreground mb-3">
                Number of Rounds
              </label>
              <motion.div
                className="grid grid-cols-5 md:flex flex-wrap gap-2 lg:gap-4 relative"
                initial={{ opacity: 0, bottom: '-16px' }}
                animate={{ opacity: 1, bottom: 0 }}
                exit={{ opacity: 0, bottom: '-16px' }}
                transition={{ duration: 0.12, delay: 0.1, type: "spring", stiffness: 180 }}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((rounds) => (
                  <motion.div
                    key={rounds}
                    className={`${rounds > 10 && !showMoreRounds ? 'hidden' : 'inline-flex'} justify-center relative`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12, delay: 0.05+(.05*rounds), type: "spring", stiffness: 180 }}
                  >
                    <Button
                      onClick={() => setMaxRounds(rounds)}
                      variant={maxRounds === rounds ? "default" : "outline"}
                      size="icon"
                      className={`transition w-full h-14 md:w-16 md:h-16 lg:w-16 rounded-lg md:rounded-xl transform active:scale-[97%] active:shadow-inner`}
                    >
                      <div className="font-bold text-base">{rounds}</div>
                    </Button>
                  </motion.div>
                ))}
              </motion.div>
              {
                showMoreRounds ? (
                  <div className="mt-4 p-2 rounded-lg bg-foreground/5 flex justify-center text-center text-sm text-muted-foreground">
                    <span>😎 Don't worry, you can increase/decrease the number of rounds while playing too</span>
                  </div>
                ) :
                (
                  <div className="mt-2 flex justify-center">
                    <Button
                        variant="ghost"
                        size={'sm'}
                        className="text-sm px-2 py-px rounded-sm hover:bg-muted hover:underline opacity-60 hover:opacity-100 transition font-normal transform active:scale-[97%] active:shadow-inner"
                        onClick={() => setShowMoreRounds(true)}
                      >
                      Show more rounds
                    </Button>
                  </div>
                )
              }
            </div>

            {/* Scoring Options */}
            <div>
              <label className="block text-lg font-medium text-foreground mb-4">
                Scoring Method
              </label>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Button
                  onClick={() => setCollectProposedScores(false)}
                  variant={!collectProposedScores ? "default" : "outline"}
                  className="transition p-4 h-auto flex-col transform active:scale-[99%] active:shadow-inner"
                >
                  <div className="font-bold">Simple Scoring</div>
                  <div className="text-xs opacity-75 text-wrap">Enter final scores at the end of each round</div>
                </Button>
                <Button
                  onClick={() => setCollectProposedScores(true)}
                  variant={collectProposedScores ? "default" : "outline"}
                  className="transition p-4 h-auto flex-col transform active:scale-[99%] active:shadow-inner"
                >
                  <div className="font-bold">Bid & Score</div>
                  <div className="text-xs opacity-75 text-wrap">Collect proposed scores before rounds, then actual scores after</div>
                </Button>
              </div>
            </div>

            {/* Leaderboard ranking */}
            <div>
              <label className="block text-lg font-medium text-foreground mb-4">
                Leaderboard
              </label>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Button
                  onClick={() => setRanking('high-wins')}
                  variant={ranking === 'high-wins' ? 'default' : 'outline'}
                  className="transition p-4 h-auto flex-col transform active:scale-[99%] active:shadow-inner"
                >
                  <div className="font-bold">Highest score wins</div>
                  <div className="text-xs opacity-75 text-wrap">Best for most games — leader has the most points</div>
                </Button>
                <Button
                  onClick={() => setRanking('low-wins')}
                  variant={ranking === 'low-wins' ? 'default' : 'outline'}
                  className="transition p-4 h-auto flex-col transform active:scale-[99%] active:shadow-inner"
                >
                  <div className="font-bold">Lowest score wins</div>
                  <div className="text-xs opacity-75 text-wrap">Best for golf-style games — fewest points wins</div>
                </Button>
              </div>
            </div>

            {/* Target score (optional) */}
            <div>
              <label className="block text-lg font-medium text-foreground mb-2">
                Target Score <span className="text-sm font-normal text-muted-foreground">(optional)</span>
              </label>
              <p className="text-sm text-muted-foreground mb-3">
                {ranking === 'high-wins'
                  ? 'Set a score to race to — standings will show how far each player is from winning.'
                  : 'Set a score that ends the game (e.g. 100 in Hearts) — once anyone reaches it, the lowest score wins.'}
              </p>
              <Input
                type="tel"
                value={targetScore}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === '' || /^\d+$/.test(value)) {
                    setTargetScoreInput(value);
                  }
                }}
                placeholder={ranking === 'high-wins' ? 'eg. 200 points' : 'eg. 100 points'}
                className="w-full"
              />
              </div>

            {/* House rules (optional, low-wins games) */}
            {ranking === 'low-wins' && (
              <div>
                <label className="block text-lg font-medium text-foreground mb-2">
                  Scoring Rules <span className="text-sm font-normal text-muted-foreground">(optional)</span>
                </label>
                <p className="text-sm text-muted-foreground mb-3">
                  House rules for games like Hearts. Scores are adjusted automatically when each round ends.
                </p>
                <ScoringRulesFields
                  draft={rulesDraft}
                  onChange={setRulesDraft}
                  targetScore={targetScore.trim() === '' ? undefined : parseInt(targetScore, 10)}
                />
              </div>
            )}

            {/* League Season (optional) */}
            {availableLeagues && availableLeagues.length > 0 && (
              <div>
                <label className="flex items-center gap-2 text-lg font-medium text-foreground mb-4">
                  <ShieldHalf className="w-5 h-5 text-muted-foreground" />
                  League Season
                  <span className="text-sm font-normal text-muted-foreground">(optional)</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Select value={selectedLeagueId || '__none__'} onValueChange={handleLeagueChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a league…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No league</SelectItem>
                      {availableLeagues.map(l => (
                        <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {selectedLeague && (
                    <Select
                      value={selectedSeasonId || '__none__'}
                      onValueChange={val => setSelectedSeasonId(val === '__none__' ? '' : val)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a season…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">No season</SelectItem>
                        {selectedLeague.seasons.map(s => (
                          <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>
            )}

            {/* Game Type */}
            <div className="hidden">
              <label className="block text-lg font-medium text-foreground mb-4">
                Game Type
              </label>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Button
                  onClick={() => setGameType('standard')}
                  variant={gameType === 'standard' ? "default" : "outline"}
                  className="p-4 h-auto flex-col"
                >
                  <div className="font-bold">Standard</div>
                  <div className="text-xs opacity-75">Common card games</div>
                </Button>
                <Button
                  onClick={() => setGameType('custom')}
                  variant={gameType === 'custom' ? "default" : "outline"}
                  className="p-4 h-auto flex-col"
                >
                  <div className="font-bold">Custom</div>
                  <div className="text-xs opacity-75">Custom rules</div>
                </Button>
              </div>
            </div>
          </div>

          {/* Continue Button */}

          {
            gameName.trim() && (
              <AnimatePresence>
                <FixedActionBar columns={1} minWidth="320px">
                  <FixedActionButton onClick={handleNext} disabled={!gameName.trim()}>
                    <span className="ml-2 font-medium">Continue to Players</span>
                  </FixedActionButton>
                </FixedActionBar>
              </AnimatePresence>
            )
          }
        </Panel>
      </div>
    </div>
  );
};