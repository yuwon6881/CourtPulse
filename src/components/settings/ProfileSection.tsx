import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Player } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { collapse, SPRING } from '../ui/motion';
import { SettingsRow, SettingsSection } from './SettingsSection';

const SAVED_MS = 2500;

interface ProfileSectionProps {
  player: Player;
  roleLabel: string;
  onUpdateOwnProfile: (updates: { name: string }) => Promise<void>;
}

export const ProfileSection: React.FC<ProfileSectionProps> = ({ player, roleLabel, onUpdateOwnProfile }) => {
  const [name, setName] = useState(player.name);
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setName(player.name);
    setError(undefined);
  }, [player.id, player.name]);

  useEffect(
    () => () => {
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    },
    []
  );

  const isDirty = name.trim() !== player.name;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError('Enter the name other players know you by.');
      return;
    }
    if (!isDirty) return;
    setError(undefined);
    setSaving(true);
    try {
      await onUpdateOwnProfile({ name: name.trim() });
    } catch (err) {
      // The name was rolled back by the caller; say why instead of claiming success.
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Your name was not saved. Check your connection and try again.'
      );
      return;
    } finally {
      setSaving(false);
    }
    setJustSaved(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), SAVED_MS);
  };

  return (
    <SettingsSection title="Profile" description="How you appear to other players.">
      <div className="p-4 sm:p-5 flex items-center gap-4">
        <Avatar name={name.trim() || player.name} seed={player.id} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-slate-900 dark:text-white font-display truncate">{player.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{player.playerTag}</p>
        </div>
        <Badge>{roleLabel}</Badge>
      </div>

      <form noValidate onSubmit={handleSave} className="p-4 sm:p-5">
        <div className="relative">
          <StyledInput
            id="settings-display-name"
            label="Display name"
            type="text"
            autoComplete="name"
            maxLength={80}
            value={name}
            error={error}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(undefined);
            }}
          />
          <span role="status" className="absolute right-0 top-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <AnimatePresence>
              {justSaved && !isDirty && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={SPRING.pop}
                  className="inline-flex items-center gap-1"
                >
                  <Check className="size-4" aria-hidden="true" />
                  Saved
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </div>
        <AnimatePresence initial={false}>
          {isDirty && (
            <motion.div variants={collapse} initial="closed" animate="open" exit="closed" className="overflow-hidden">
              <div className="flex justify-end gap-2 pt-3 max-sm:[&>button]:flex-1">
                <Button
                  disabled={saving}
                  onClick={() => {
                    setName(player.name);
                    setError(undefined);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={saving}>
                  Save name
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      <SettingsRow label="Rating across all clubs">
        <span className="font-mono tabular-nums">{player.ratingScore}</span> points
        <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
          {player.wins} {player.wins === 1 ? 'win' : 'wins'}, {player.losses}{' '}
          {player.losses === 1 ? 'loss' : 'losses'}
        </span>
      </SettingsRow>
    </SettingsSection>
  );
};
