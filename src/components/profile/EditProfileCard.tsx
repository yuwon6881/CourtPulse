import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { SPRING } from '../ui/motion';

interface EditProfileCardProps {
  playerId: string;
  playerTag: string;
  name: string;
  error?: string;
  saving: boolean;
  saved: boolean;
  onChangeName: (name: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Name editor that previews how the player appears to everyone else. */
export const EditProfileCard: React.FC<EditProfileCardProps> = ({
  playerId,
  playerTag,
  name,
  error,
  saving,
  saved,
  onChangeName,
  onSubmit,
}) => (
  <form noValidate onSubmit={onSubmit} className="surface p-4 sm:p-6 max-w-2xl space-y-6">
    <div className="flex items-center gap-4">
      <Avatar name={name || '?'} seed={playerId} size="xl" />
      <div className="min-w-0">
        <p className="font-display font-bold text-lg text-slate-900 dark:text-white break-words">
          {name.trim() || 'Your name'}
        </p>
        <p className="text-xs text-slate-600 dark:text-slate-400">{playerTag}</p>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          This is how you appear on rosters, matches and standings.
        </p>
      </div>
    </div>
    <StyledInput
      id="profile-display-name"
      label="Display name"
      type="text"
      autoComplete="name"
      maxLength={80}
      value={name}
      error={error}
      onChange={(e) => onChangeName(e.target.value)}
    />
    <div className="flex items-center justify-end gap-3">
      <AnimatePresence>
        {saved && (
          <motion.span
            role="status"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING.pop}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <CheckCircle2 className="size-4 shrink-0" />
            Name saved
          </motion.span>
        )}
      </AnimatePresence>
      <Button type="submit" variant="primary" loading={saving} className="max-sm:flex-1">
        Save name
      </Button>
    </div>
  </form>
);
