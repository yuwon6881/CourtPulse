import React from 'react';
import { UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { ActionMenu } from '../ui/ActionMenu';
import { AvatarStack } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DateBlock } from '../ui/DateBlock';
import { listItem } from '../ui/motion';
import { SlotMeter } from '../ui/SlotMeter';
import { MyStatusBadge, ProximityBadge, upcomingSessionMenu } from './SessionBits';
import type { UpcomingSession } from './upcomingSession';

interface UpcomingSessionCardProps {
  view: UpcomingSession;
  showClubName: boolean;
  joining: boolean;
  onOpen: () => void;
  onJoin: () => void;
  onCopyInvite: () => void;
  onRepeat: () => void;
}

export const UpcomingSessionCard: React.FC<UpcomingSessionCardProps> = ({
  view,
  showClubName,
  joining,
  onOpen,
  onJoin,
  onCopyInvite,
  onRepeat,
}) => {
  const { session, date } = view;
  const going = view.myStatus === 'going';
  return (
    <motion.li variants={listItem} className="surface surface-interactive relative p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex gap-3.5">
        <DateBlock
          weekday={date.weekdayShort}
          day={date.dayNum}
          month={date.monthShort}
          label={date.fullLabel}
          tone={going ? 'brand' : 'neutral'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white min-w-0 break-words">
              {/* The title is the card's link: its hit area covers the whole card. */}
              <button
                type="button"
                onClick={onOpen}
                className="text-left cursor-pointer focus:outline-none after:absolute after:inset-0 after:rounded-[20px] focus-visible:after:ring-3 focus-visible:after:ring-emerald-500/40"
              >
                {session.title}
              </button>
            </h3>
            <ActionMenu
              label={`More actions for ${session.title}`}
              items={upcomingSessionMenu({ view, onCopyInvite, onRepeat })}
              className="z-10 -mr-2.5 -mt-2.5 sm:-mr-1.5 sm:-mt-1"
            />
          </div>
          <p className="mt-0.5 text-sm font-semibold font-mono text-slate-800 dark:text-slate-200">
            {session.startTime}–{session.endTime}{' '}
            <span className="text-2xs font-medium text-slate-500 dark:text-slate-400">{view.zoneLabel}</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 break-words">
            {view.place}
            {view.extendTo > 0 ? ` (up to ${view.extendTo} courts)` : ''}
          </p>
          {showClubName && (
            <p className="mt-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300 break-words">
              {view.club.name}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-1.5 empty:hidden">
            <ProximityBadge view={view} />
            {!view.booked && <Badge tone="warning">Court not booked</Badge>}
            {view.paysBefore && <Badge tone="warning">Pay before the game</Badge>}
          </div>
        </div>
      </div>

      <div className="mt-auto space-y-3">
        <SlotMeter filled={view.headcount} total={session.maxPlayers} />
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 min-h-10 sm:min-h-8">
          <div className="flex items-center gap-2.5">
            <AvatarStack people={view.people} max={3} />
            <p className="text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold font-mono text-slate-900 dark:text-white">
                {view.headcount} of {session.maxPlayers}
              </span>{' '}
              going
              <span className="block text-2xs">
                {view.estimatedShare !== null
                  ? `About ${formatClubCurrency(view.estimatedShare, view.club)} each`
                  : 'Fee to be confirmed'}
              </span>
            </p>
          </div>
          {view.canJoin ? (
            <Button
              variant="tonal"
              size="sm"
              icon={<UserPlus />}
              loading={joining}
              onClick={onJoin}
              className="relative z-10"
            >
              {joining ? 'Joining' : 'Join'}
            </Button>
          ) : (
            <MyStatusBadge view={view} />
          )}
        </div>
      </div>
    </motion.li>
  );
};
