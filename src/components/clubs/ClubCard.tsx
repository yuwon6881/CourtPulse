import React from 'react';
import { motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import type { Club, Player, Session } from '../../types';
import { AvatarStack } from '../ui/Avatar';
import { listItem } from '../ui/motion';
import { ClubBadges, type ClubRole } from './ClubBadges';
import { ClubMark } from './ClubMark';
import { findNextSession, plural, shortSessionDate } from './clubFormat';

interface ClubCardProps {
  club: Club;
  members: Player[];
  sessions: Session[];
  role: ClubRole;
  requested?: boolean;
  /** Opens the club page; without it the card is not pressable (a club you have not joined). */
  onOpen?: () => void;
  /** The card's one action. */
  action?: React.ReactNode;
}

export const ClubCard: React.FC<ClubCardProps> = ({
  club,
  members,
  sessions,
  role,
  requested = false,
  onOpen,
  action,
}) => {
  const next = findNextSession(club, sessions);
  return (
    <motion.article
      variants={listItem}
      className={`surface relative p-4 sm:p-5 flex flex-col gap-4 ${onOpen ? 'surface-interactive' : ''}`}
    >
      <div className="flex items-start gap-3.5">
        <ClubMark club={club} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white min-w-0 break-words">
              {onOpen ? (
                <button
                  type="button"
                  onClick={onOpen}
                  className="text-left cursor-pointer focus-visible:outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-emerald-500/35"
                >
                  {club.name}
                </button>
              ) : (
                club.name
              )}
            </h3>
            {onOpen && (
              <ChevronRight className="size-5 mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            )}
          </div>
          {club.description && (
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2 text-pretty">
              {club.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5 empty:hidden">
            <ClubBadges club={club} role={role} requested={requested} />
          </div>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 min-w-0">
        <div className="flex flex-1 items-center gap-2.5 min-w-36">
          <AvatarStack people={members} max={action ? 3 : 5} />
          <div className="min-w-0 text-2xs text-slate-600 dark:text-slate-400">
            <p className="font-semibold text-slate-800 dark:text-slate-200">{plural(members.length, 'member')}</p>
            <p className="truncate">
              {next
                ? `Next ${shortSessionDate(next)}`
                : `Run by ${club.clubOwnerName || 'the club owner'}`}
            </p>
          </div>
        </div>
        {action && <div className="relative shrink-0 flex items-center">{action}</div>}
      </div>
    </motion.article>
  );
};
