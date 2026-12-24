import React from 'react';
import { MapPin } from 'lucide-react';
import type { Club, Session } from '../../types';
import { getSessionDateDisplay } from '../../utils/badmintonLogic';
import { Badge } from '../ui/Badge';

interface SessionPanelProps {
  session: Session;
  club: Club | null;
  /** `summary` keeps the panel short on phones, where a form follows it. */
  size?: 'hero' | 'summary';
  /** The session title is the page heading on the invite, and only a reminder beside the form. */
  headingAs?: 'h1' | 'p';
}

/** The session someone was invited to, set out like the board at the side of the court. */
export const SessionPanel: React.FC<SessionPanelProps> = ({
  session,
  club,
  size = 'hero',
  headingAs: Heading = 'p',
}) => {
  const date = getSessionDateDisplay(session.sessionDate);
  const isProposed = session.bookingStatus === 'pending';
  const isCompleted = session.bookingStatus === 'completed';
  const summary = size === 'summary';
  const dateLabel = date.dayInt ? `${date.weekdayLong} ${date.dayInt} ${date.monthShort}` : date.fullLabel;

  return (
    <div
      className={`px-5 sm:px-8 lg:px-[11cqw] lg:mt-auto lg:pb-10 ${
        summary ? 'pt-5 pb-6 sm:pt-8 sm:pb-9' : 'pt-8 pb-8 sm:pt-12 sm:pb-10'
      }`}
    >
      <div className={`flex-wrap items-center gap-x-2.5 gap-y-2 ${summary ? 'hidden lg:flex' : 'flex'}`}>
        <span className="text-sm font-semibold text-white/90 break-words min-w-0">{club?.name || 'Club session'}</span>
        <Badge tone="onCourt">
          {isCompleted ? 'Finished' : isProposed ? 'Court not booked yet' : 'Court booked'}
        </Badge>
      </div>

      <Heading
        className={`font-bold font-display break-words text-balance ${
          summary ? 'text-lg sm:text-2xl lg:text-3xl lg:mt-3' : 'text-2xl sm:text-3xl mt-3'
        }`}
      >
        {session.title}
      </Heading>

      <div className={summary ? 'mt-2 lg:mt-8' : 'mt-6 lg:mt-8'}>
        <p className={`font-semibold ${summary ? 'text-sm lg:text-lg' : 'text-base sm:text-lg'}`}>{dateLabel}</p>
        <p
          className={`font-score whitespace-nowrap ${
            summary
              ? 'text-3xl lg:text-[15.5cqw] lg:leading-[0.95]'
              : 'text-[clamp(3.25rem,17vw,6rem)] lg:text-[15.5cqw] leading-[0.95] mt-1'
          }`}
        >
          {session.startTime}
          <span className="font-medium text-white/60 mx-[0.12em]">–</span>
          {session.endTime}
        </p>
      </div>

      <p className={`flex items-start gap-2 text-sm text-white/90 ${summary ? 'mt-2 lg:mt-6' : 'mt-5 lg:mt-6'}`}>
        <MapPin className="size-[18px] shrink-0 mt-0.5" aria-hidden="true" />
        <span className="min-w-0 break-words">
          <span className="font-semibold text-white">{session.venue}</span>
          <span className={summary ? 'hidden lg:block' : 'block'}>
            {isProposed ? 'Court to be confirmed once enough people join' : session.courtNumbers || 'Court 1'}
          </span>
        </span>
      </p>
    </div>
  );
};
