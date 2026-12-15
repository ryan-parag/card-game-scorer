import React, { useEffect, useState } from 'react';
import { Game } from '../types/game';
import { Modal } from './ui/Modal';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { GameTemplateConfig, templateConfigFromGame } from '../utils/gameTemplates';
import { resolveRanking } from '../utils/playerRanking';

interface SaveTemplateModalProps {
  open: boolean;
  onClose: () => void;
  game: Game;
  onSave: (name: string, config: GameTemplateConfig) => Promise<string | null>;
}

export const SaveTemplateModal: React.FC<SaveTemplateModalProps> = ({ open, onClose, game, onSave }) => {
  const config = templateConfigFromGame(game);
  const [name, setName] = useState(config.gameName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setName(templateConfigFromGame(game).gameName);
      setError(null);
      setSaved(false);
    }
  }, [open, game]);

  const handleSave = async () => {
    setSaving(true);
    const result = await onSave(name, config);
    setSaving(false);
    if (result) setError(result);
    else setSaved(true);
  };

  const details = [
    `${config.maxRounds} ${config.maxRounds === 1 ? 'round' : 'rounds'}`,
    resolveRanking(game) === 'low-wins' ? 'lowest score wins' : 'highest score wins',
    config.targetScore !== undefined ? `target ${config.targetScore}` : null,
    config.scoringRules ? 'house rules' : null,
    `${config.players.length} players`,
  ].filter(Boolean).join(' · ');

  return (
    <Modal open={open} onClose={onClose} closeOnBackdropClick className="max-w-sm">
      <h2 className="text-lg font-bold mb-1">Save as template</h2>
      {saved ? (
        <>
          <p className="text-sm text-muted-foreground mb-5">
            Saved. Pick <span className="font-medium text-foreground">{name.trim()}</span> under Templates when you start a new game.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground mb-4">
            Start new games with the same setup and players in one tap.
          </p>
          <label htmlFor="template-name" className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
            Template name
          </label>
          <Input
            id="template-name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
          />
          <p className="text-xs text-muted-foreground mt-2">{details}</p>
          {error && <p className="text-sm text-red-500 mt-3">{error}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving || !name.trim()}>
              {saving ? 'Saving…' : 'Save template'}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
};
