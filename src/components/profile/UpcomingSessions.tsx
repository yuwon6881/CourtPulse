import React from 'react';
import type { Club, RsvpStatus, Session, SessionRsvp } from '../../types';
import {
  evaluateJoinWindow,
  evaluateTapOutWindow,
  getSessionGoingHeadcount,
} from '../../utils/badmintonLogic';
import { getTimeZoneShortLabel, resolveClubTimeZone } from '../../utils/clubTime';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { FormAlertBanner } from '../ui/FormControls';
import { SectionHeader } from '../ui/PageHeader';
import { SessionLine } from './SessionLine';

export interface PendingLeave {
  session: Session;
  status: RsvpStatus;
  penaltyPercent: number;
  isPenaltyWindow: boolean;
}

interface UpcomingSessionsProps {
  clubName: string;
  items: { session: Session; rsvp: SessionRsvp | null }[];
  rsvps: SessionRsvp[];
  clubFor: (clubId: string) => Club;
  nowMs: number;
  /** Only the player themselves can join or leave from here. */
  isSelf: boolean;
  isManagerOf: (clubId: string) => boolean;
  busy: boolean;
  error: string | null;
  moneyForClub: (clubId: string | undefined, amount: number) => string;
  onJoin: (session: Session) => void;
  onLeave: (pending: PendingLeave) => void;
  onOpenSession?: (sessionId: string) => void;
}

export const UpcomingSessions: React.FC<UpcomingSessionsProps> = ({
  clubName,
  items,
  rsvps,
  clubFor,
  nowMs,
  isSelf,
  isManagerOf,
  busy,
  error,
  moneyForClub,
  onJoin,
  onLeave,
  onOpenSession,
}) => (
  <section className="surface p-4 sm:p-6">
    <SectionHeader title="Coming up" count={items.length > 0 ? items.length : undefined} />
    <FormAlertBanner message={error} className="mt-3" />
    {items.length === 0 ? (
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
        Nothing planned in {clubName} yet. New sessions show up here.
      </p>
    ) : (
      <ul className="-mb-2 mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
        {items.map(({ session, rsvp }) => {
          const sessionClub = clubFor(session.clubId);
          // Windows follow the stored startsAt and the CLUB's zone, not the device's
          const zone = resolveClubTimeZone(sessionClub.timezone);
          const policy = evaluateTapOutWindow(session, sessionClub, nowMs, zone);
          const isGoing = rsvp?.status === 'going';
          const isLateOut = rsvp?.status === 'late_out';
          const isOut = rsvp?.status === 'out' || isLateOut;
          // Same gates as the session portal: no joining after the start (or with an unreadable
          // start time), not when full, and a late cancellation is final. Capacity is advisory
          // (rules cannot count rows).
          const isManager = isManagerOf(session.clubId);
          const joinWindow = evaluateJoinWindow(session, nowMs, zone);
          const headcount = getSessionGoingHeadcount(rsvps.filter((r) => r.sessionId === session.id));
          const isFull = headcount >= session.maxPlayers;
          const joinBlocked =
            !isGoing && ((!isManager && !joinWindow.canJoin) || (!isManager && isLateOut) || isFull);
          const joinBlockedLabel =
            !isManager && isLateOut ? 'Locked' : !isManager && !joinWindow.canJoin ? 'Closed' : 'Full';

          return (
            <SessionLine
              key={session.id}
              session={session}
              onOpen={onOpenSession}
              actions={
                <>
                  {isGoing ? (
                    <Badge tone="brand">Going</Badge>
                  ) : isLateOut ? (
                    <Badge tone="warning">Cancelled late</Badge>
                  ) : (
                    <Badge>{isOut ? 'Not going' : 'No reply yet'}</Badge>
                  )}
                  {isSelf &&
                    (!isGoing ? (
                      <Button
                        size="sm"
                        variant="tonal"
                        className="min-w-24 sm:min-w-20"
                        disabled={busy || joinBlocked}
                        title={
                          joinBlocked
                            ? isFull
                              ? 'This session is full'
                              : joinWindow.reason || 'A late cancellation cannot be undone here'
                            : undefined
                        }
                        onClick={() => onJoin(session)}
                      >
                        {joinBlocked ? joinBlockedLabel : 'Join'}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="min-w-24 sm:min-w-20"
                        disabled={busy || !policy.canTapOut}
                        title={policy.canTapOut ? undefined : policy.policySummary}
                        onClick={() =>
                          onLeave({
                            session,
                            status: policy.isPenaltyWindow ? 'late_out' : 'out',
                            penaltyPercent: policy.penaltyPercent,
                            isPenaltyWindow: policy.isPenaltyWindow,
                          })
                        }
                      >
                        {!policy.canTapOut
                          ? 'Locked'
                          : policy.isPenaltyWindow
                          ? `Leave (${policy.penaltyPercent}% fee)`
                          : 'Leave'}
                      </Button>
                    ))}
                </>
              }
            >
              <p className="font-mono">
                {session.startTime}–{session.endTime} {getTimeZoneShortLabel(zone, nowMs)}
              </p>
              <p>
                {[session.venue, session.courtNumbers].filter(Boolean).join(', ')}.{' '}
                <span className="whitespace-nowrap">
                  Court fee {moneyForClub(session.clubId, session.courtFee)}
                </span>
              </p>
              {isLateOut ? (
                <p className="text-amber-700 dark:text-amber-400">
                  Charged {rsvp?.penaltyPercentApplied ?? sessionClub.lateCancelFeePercent}% of the share
                </p>
              ) : (
                <p className={isGoing && policy.isPenaltyWindow ? 'text-amber-700 dark:text-amber-400' : ''}>
                  {policy.policySummary}
                </p>
              )}
            </SessionLine>
          );
        })}
      </ul>
    )}
  </section>
);
