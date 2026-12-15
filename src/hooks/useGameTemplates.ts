import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { GameTemplate, GameTemplateConfig } from '../utils/gameTemplates';

const LOCAL_KEY = 'scorekeeper-game-templates';

// Signed-out templates live on this device only.
const readLocal = (): GameTemplate[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
  } catch {
    return [];
  }
};
const writeLocal = (templates: GameTemplate[]) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(templates));
  } catch (error) {
    console.error('Failed to save templates on this device:', error);
  }
};

// The current user's saved game templates, newest first. Synced to their
// account when signed in, kept on the device otherwise.
export function useGameTemplates(userId: string | undefined) {
  const [templates, setTemplates] = useState<GameTemplate[]>([]);
  const useAccount = !!supabase && !!userId;

  const load = useCallback(async () => {
    if (!useAccount) {
      setTemplates(readLocal());
      return;
    }
    const { data, error } = await supabase!
      .from('game_templates')
      .select('id, name, config, created_at')
      .order('created_at', { ascending: false });
    if (!error) setTemplates((data ?? []) as GameTemplate[]);
  }, [useAccount]);

  useEffect(() => {
    load();
  }, [load, userId]);

  // Returns an error message, or null once saved.
  const saveTemplate = async (name: string, config: GameTemplateConfig): Promise<string | null> => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return 'Give the template a name.';

    if (!useAccount) {
      const template: GameTemplate = { id: crypto.randomUUID(), name: trimmed, config, created_at: new Date().toISOString() };
      const next = [template, ...readLocal()];
      writeLocal(next);
      setTemplates(next);
      return null;
    }

    const { data, error } = await supabase!
      .from('game_templates')
      .insert({ name: trimmed, config })
      .select('id, name, config, created_at')
      .single();
    if (error) return 'Could not save the template. Please try again.';
    setTemplates((prev) => [data as GameTemplate, ...prev]);
    return null;
  };

  const deleteTemplate = async (id: string): Promise<void> => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (!useAccount) {
      writeLocal(readLocal().filter((t) => t.id !== id));
      return;
    }
    const { error } = await supabase!.from('game_templates').delete().eq('id', id);
    if (error) load();
  };

  return { templates, saveTemplate, deleteTemplate };
}
