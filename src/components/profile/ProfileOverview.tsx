import React from 'react';
import type { BadmintonMatch, Session, SessionRsvp } from '../../types';
import { getRsvpCashPaid } from '../../utils/badmintonLogic';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/PageHeader';
import { MatchScoreline } from './MatchScoreline';
import { sessionDayLabel } from './profileFormat';
import { SessionLine } from './SessionLine';

interface RecentMatchesProps {
  matches: BadmintonMatch[];
  playerId: string;
  /** "you" or the player's name, with the verb that fits. */
  whoPlays: string;
  sessionById: Map<string, Session>;
  onSeeAll: () => void;
}

const PREVIEW_COUNT = 4;

export const RecentMatches: React.FC<RecentMatchesProps> = ({
  matches,
  playerId,
  whoPlays,
  sessionById,
  onSeeAll,
}) => (
  <section className="surface p-4 sm:p-5">
    <SectionHeader
      title="Recent matches"
      action={
        matches.length > PREVIEW_COUNT && (
          <Button variant="ghost" size="sm" onClick={onSeeAll} className="-mr-2 -my-2">
            See all {matches.length}
          </Button>
        )
      }
    />
    {matches.length === 0 ? (
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
        Results appear here once {whoPlays} a scored match.
      </p>
    ) : (
      <ul className="-mb-2 mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
        {matches.slice(0, PREVIEW_COUNT).map((m) => {
          const session = sessionById.get(m.sessionId);
          return (
            <MatchScoreline
              key={m.id}
              match={m}
              playerId={playerId}
              context={session && sessionDayLabel(session.sessionDate)}
              className="py-3.5"
            />
          );
        })}
      </ul>
    )}
  </section>
);

function attendanceLine(rsvp: SessionRsvp | null, showFees: boolean): string {
  if (!rsvp) return 'Played';
  if (rsvp.status === 'out') return 'Did not play';
  if (rsvp.status === 'late_out') {
    return showFees ? `Cancelled late, charged ${rsvp.penaltyPercentApplied}%` : 'Cancelled late';
  }
  return rsvp.attendanceOutcome === 'no_show' ? 'Did not show up' : 'Attended';
}

interface RecentSessionsProps {
  records: { session: Session; rsvp: SessionRsvp | null }[];
  moneyForClub: (clubId: string | undefined, amount: number) => string;
  /** Whether the viewer may see what this player owes and has paid in a club. */
  showFeesFor: (clubId: string) => boolean;
  onOpenSession?: (sessionId: string) => void;
}

export const RecentSessions: React.FC<RecentSessionsProps> = ({
  records,
  moneyForClub,
  showFeesFor,
  onOpenSession,
}) => (
  <section className="surface p-4 sm:p-5">
    <SectionHeader title="Recent sessions" />
    {records.length === 0 ? (
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
        Sessions appear here once they have been played.
      </p>
    ) : (
      <ul className="-mb-2 mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
        {records.slice(0, 5).map(({ session, rsvp }) => {
          const showFees = showFeesFor(session.clubId);
          const paidSoFar = rsvp ? getRsvpCashPaid(rsvp) : 0;
          return (
            <SessionLine
              key={session.id}
              session={session}
              onOpen={onOpenSession}
              aside={
                !showFees ? undefined : rsvp && session.feeSplitFinalized ? (
                  <>
                    <span className="block font-score text-xl text-slate-900 dark:text-white">
                      {moneyForClub(session.clubId, rsvp.feeShare)}
                    </span>
                    {rsvp.paidStatus === 'paid' ? (
                      <Badge tone="brand">Paid</Badge>
                    ) : rsvp.paidStatus === 'pending_approval' ? (
                      <Badge tone="info">Being checked</Badge>
                    ) : (
                      <Badge tone="warning">{paidSoFar > 0 ? 'Part paid' : 'Unpaid'}</Badge>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">No bill yet</span>
                )
              }
            >
              <p>{attendanceLine(rsvp, showFees)}</p>
              {showFees && rsvp && session.feeSplitFinalized && rsvp.paidStatus !== 'paid' && paidSoFar > 0 && (
                <p>{moneyForClub(session.clubId, paidSoFar)} already paid</p>
              )}
            </SessionLine>
          );
        })}
      </ul>
    )}
  </section>
);
