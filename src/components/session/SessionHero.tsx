import React from 'react';
import { MapPin, Share2 } from 'lucide-react';
import type { Session } from '../../types';
import { getSessionDateDisplay } from '../../utils/badmintonLogic';
import type { getSessionProximityBadge } from '../../utils/sessionQoLHelpers';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { AvatarStack } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { IconButton } from '../ui/Button';
import { CourtLines } from '../ui/CourtLines';
import { NumberTicker } from '../ui/NumberTicker';
import { SlotMeter } from '../ui/SlotMeter';

interface SessionHeroProps {
  session: Session;
  /** Where the session stands: proposed, waiting for the split, settled. Null when there is nothing to add. */
  status: string | null;
  proximity: ReturnType<typeof getSessionProximityBadge>;
  zoneLabel: string;
  zoneName: string;
  /** Courts the booking can still grow to; 0 when fixed. */
  extendTo: number;
  hostName: string | null;
  people: { id: string; name: string }[];
  headcount: number;
  guestCount: number;
  /** The game is over: no spots left to advertise. */
  ended: boolean;
  /** Finalized sessions show who has settled instead of who is in. */
  settled: { paid: number; total: number } | null;
  shareLabel: string;
  onShare: () => void;
  menu: ActionMenuItem[];
  /** The viewer's own answer and actions. */
  children?: React.ReactNode;
}

/** The court panel of one session: when, where, who is in, and the viewer's own answer. */
export const SessionHero: React.FC<SessionHeroProps> = ({
  session,
  status,
  proximity,
  zoneLabel,
  zoneName,
  extendTo,
  hostName,
  people,
  headcount,
  guestCount,
  ended,
  settled,
  shareLabel,
  onShare,
  menu,
  children,
}) => {
  const date = getSessionDateDisplay(session.sessionDate);
  const spotsLeft = Math.max(0, session.maxPlayers - headcount);
  const guestWord = `${guestCount} ${guestCount === 1 ? 'guest' : 'guests'}`;
  const live = proximity?.kind === 'live';
  const place = session.courtNumbers && session.courtNumbers !== 'TBD'
    ? `${session.venue}, ${session.courtNumbers}`
    : session.venue;

  return (
    <section aria-labelledby="session-title" className="relative overflow-hidden rounded-3xl bg-court text-white">
      <CourtLines animated className="absolute inset-0 w-full h-full text-white/7" />
      <div className="relative p-5 sm:p-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-h-8">
              {proximity && (
                <Badge tone="onCourt">
                  {live && (
                    <span className="relative flex size-1.5" aria-hidden="true">
                      <span className="absolute inset-0 rounded-full bg-current opacity-60 motion-safe:animate-ping" />
                      <span className="relative size-1.5 rounded-full bg-current" />
                    </span>
                  )}
                  {live ? 'Playing now' : proximity.label}
                </Badge>
              )}
              {status && <Badge tone="onCourt">{status}</Badge>}
            </div>
            <div className="flex items-center gap-1.5 -mt-1.5 -mr-1.5 sm:mt-0 lg:hidden">
              <HeroActions shareLabel={shareLabel} onShare={onShare} menu={menu} title={session.title} />
            </div>
          </div>

          <p className="mt-3 text-sm font-semibold text-white/90">
            {date.weekdayLong}, {date.dayInt} {date.monthShort}
          </p>
          <p
            className="font-score text-[clamp(2.5rem,13vw,3.25rem)] sm:text-[4.25rem] leading-[0.95] mt-1 whitespace-nowrap"
            title={`Times are in the club's time zone, ${zoneName}`}
          >
            {session.startTime}
            <span className="text-white/60">–{session.endTime}</span>
            <span className="ml-2 align-baseline font-sans text-xs font-semibold text-white/75">{zoneLabel}</span>
          </p>
          <h1 id="session-title" className="mt-4 text-xl font-bold font-display break-words">
            {session.title}
          </h1>
          <p className="mt-1.5 text-xs text-white/85 flex items-start gap-1.5">
            <MapPin className="size-4 shrink-0 mt-px" aria-hidden="true" />
            <span className="min-w-0 break-words text-pretty">
              {place}
              {extendTo > 0 ? ` (up to ${extendTo} courts)` : ''}
            </span>
          </p>
          {hostName && <p className="mt-1 pl-5.5 text-xs text-white/75">Hosted by {hostName}</p>}
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div className="hidden lg:flex justify-end gap-1.5 -mr-1.5">
            <HeroActions shareLabel={shareLabel} onShare={onShare} menu={menu} title={session.title} />
          </div>
          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2.5">
                <p className="leading-none">
                  <span className="font-score text-3xl">
                    <NumberTicker value={settled ? settled.paid : headcount} className="font-score" />
                    <span className="text-white/60">/{settled ? settled.total : session.maxPlayers}</span>
                  </span>
                  <span className="ml-1.5 text-xs font-semibold text-white/85">{settled ? 'settled' : ended ? 'played' : 'going'}</span>
                </p>
                <AvatarStack people={people} max={5} ringClassName="ring-court" />
              </div>
              <SlotMeter
                filled={settled ? settled.paid : headcount}
                total={settled ? settled.total : session.maxPlayers}
                tone="onCourt"
                className="mt-3"
              />
              <p className="mt-2.5 text-2xs text-white/85">
                {settled
                  ? `${headcount} played${guestCount > 0 ? `, including ${guestWord}` : ''}`
                  : ended
                  ? 'Costs still to be split'
                  : `${spotsLeft === 0 ? 'Full' : `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`}${
                      guestCount > 0 ? `, ${guestWord} coming` : ''
                    }`}
              </p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
};

const HeroActions: React.FC<{
  shareLabel: string;
  onShare: () => void;
  menu: ActionMenuItem[];
  title: string;
}> = ({ shareLabel, onShare, menu, title }) => (
  <>
    <IconButton label={shareLabel} variant="onCourtQuiet" size="sm" onClick={onShare}>
      <Share2 />
    </IconButton>
    <ActionMenu label={`More actions for ${title}`} variant="onCourtQuiet" items={menu} />
  </>
);
