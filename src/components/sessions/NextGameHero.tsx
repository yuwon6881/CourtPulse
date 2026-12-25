import React from 'react';
import { Check, MapPin, UserPlus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { ActionMenu } from '../ui/ActionMenu';
import { AvatarStack } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { CourtLines } from '../ui/CourtLines';
import { SPRING } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';
import { SlotMeter } from '../ui/SlotMeter';
import { ProximityBadge, upcomingSessionMenu } from './SessionBits';
import type { UpcomingSession } from './upcomingSession';

interface NextGameHeroProps {
  view: UpcomingSession;
  showClubName: boolean;
  joining: boolean;
  onOpen: () => void;
  onJoin: () => void;
  onCopyInvite: () => void;
  onRepeat: () => void;
}

/** The court panel at the top of Sessions: when the next game is, who is in, and the one thing to do. */
export const NextGameHero: React.FC<NextGameHeroProps> = ({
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
  const heading = going ? 'Your next game' : view.canJoin ? 'Next game to join' : 'Next up';

  return (
    <section aria-label={heading} className="relative overflow-hidden rounded-3xl bg-court text-white">
      <CourtLines animated className="absolute inset-0 w-full h-full text-white/7" />
      <div className="relative p-5 sm:p-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3 min-h-8">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-white/85">{heading}</p>
              <ProximityBadge view={view} onCourt />
              {!view.booked && <Badge tone="onCourt">Court not booked</Badge>}
            </div>
            <ActionMenu
              label={`More actions for ${session.title}`}
              variant="onCourtQuiet"
              items={upcomingSessionMenu({ view, onCopyInvite, onRepeat })}
              className="-mr-1.5"
            />
          </div>

          <p className="mt-4 text-sm font-semibold text-white/90">
            {date.weekdayLong}, {date.dayInt} {date.monthShort}
          </p>
          <p className="font-score text-[clamp(2.5rem,13vw,3.25rem)] sm:text-[4.25rem] leading-[0.95] mt-1 whitespace-nowrap">
            {session.startTime}
            <span className="text-white/60">–{session.endTime}</span>
            <span className="ml-2 align-baseline font-sans text-xs font-semibold text-white/75">{view.zoneLabel}</span>
          </p>
          <h2 className="mt-4 text-lg font-bold font-display break-words">{session.title}</h2>
          <p className="mt-1 text-xs text-white/85 flex items-start gap-1.5">
            <MapPin className="size-4 shrink-0 mt-px" aria-hidden="true" />
            <span className="min-w-0 break-words text-pretty">
              {view.place}
              {view.extendTo > 0 ? ` (up to ${view.extendTo} courts)` : ''}
              {showClubName ? `, ${view.club.name}` : ''}
            </span>
          </p>
        </div>

        <div className="flex flex-col justify-end gap-4">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2.5">
              <p className="leading-none">
                <span className="font-score text-3xl">
                  <NumberTicker value={view.headcount} className="font-score" />
                  <span className="text-white/60">/{session.maxPlayers}</span>
                </span>
                <span className="ml-1.5 text-xs font-semibold text-white/85">going</span>
              </p>
              <AvatarStack people={view.people} max={5} ringClassName="ring-court" />
            </div>
            <SlotMeter filled={view.headcount} total={session.maxPlayers} tone="onCourt" className="mt-3" />
            <p className="mt-2.5 text-2xs text-white/85">
              {view.estimatedShare !== null
                ? `About ${formatClubCurrency(view.estimatedShare, view.club)} each`
                : 'Court fee to be confirmed'}
              {view.paysBefore ? ', paid before the game' : ''}
            </p>
          </div>

          <div className="space-y-2.5">
            <AnimatePresence mode="popLayout" initial={false}>
              {going ? (
                <motion.div
                  key="going"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={SPRING.pop}
                  className="flex items-center gap-2.5"
                >
                  <span className="size-8 rounded-full bg-white text-emerald-800 inline-flex items-center justify-center shrink-0">
                    <Check className="size-4.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      You're in{view.myGuests > 0 ? `, plus ${view.myGuests}` : ''}
                    </span>
                    <span className="block text-2xs text-white/85">{view.policy.policySummary}</span>
                  </span>
                </motion.div>
              ) : view.canJoin ? (
                <motion.div key="join" exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.12 }}>
                  <Button
                    variant="onCourt"
                    size="lg"
                    fullWidth
                    icon={<UserPlus />}
                    loading={joining}
                    onClick={onJoin}
                  >
                    {joining ? 'Joining' : 'Join session'}
                  </Button>
                </motion.div>
              ) : (
                <motion.p key="closed" className="text-xs font-semibold text-white/90">
                  {view.myStatus === 'late_out'
                    ? `You left late (${view.lateOutPercent}% fee)`
                    : view.spotsLeft === 0
                    ? 'This session is full'
                    : view.myStatus === 'out'
                    ? 'You are not going'
                    : `${view.spotsLeft} ${view.spotsLeft === 1 ? 'spot' : 'spots'} left`}
                </motion.p>
              )}
            </AnimatePresence>
            <Button variant="onCourtQuiet" size="lg" fullWidth onClick={onOpen}>
              {view.canManage ? 'Manage session' : 'View session'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};
