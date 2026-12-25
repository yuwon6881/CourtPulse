import React from 'react';
import type { Club, OutstandingDebtItem, Session, SessionRsvp } from '../../types';
import { formatClubCurrency, getRsvpGuestCount } from '../../utils/badmintonLogic';
import { hasWalletUse } from '../../utils/walletChange';
import { describeWalletPaidMethod } from '../../utils/walletPreview';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/PageHeader';
import { takeBackLabel } from '../wallet/walletWords';
import { SessionLine } from './SessionLine';

interface FeeHistoryProps {
  clubName: string;
  playerId: string;
  records: { session: Session; rsvp: SessionRsvp | null }[];
  clubById: Map<string, Club>;
  /** Sessions settled by a pass, credit or waiver rather than money. */
  coveredCount: number;
  isSelf: boolean;
  moneyForClub: (clubId: string | undefined, amount: number) => string;
  onReportPaid: (rsvpId: string) => void;
  /** Takes a pass, credit or a waiver back off a session, for whoever runs the club. */
  onTakeBack?: (bill: OutstandingDebtItem) => void;
  onOpenSession?: (sessionId: string) => void;
}

/** Every finished session in one club with what it cost this player and how it was settled. */
export const FeeHistory: React.FC<FeeHistoryProps> = ({
  clubName,
  playerId,
  records,
  clubById,
  coveredCount,
  isSelf,
  moneyForClub,
  onReportPaid,
  onTakeBack,
  onOpenSession,
}) => (
  <section className="surface p-4 sm:p-6">
    <SectionHeader
      title="Past sessions"
      count={records.length > 0 ? records.length : undefined}
      description={
        coveredCount > 0
          ? `${coveredCount} covered by credit, a free session or waived fees`
          : undefined
      }
    />
    {records.length === 0 ? (
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
        Finished {clubName} sessions and their costs will be listed here.
      </p>
    ) : (
      <ul className="-mb-2 mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
        {records.map(({ session, rsvp }) => {
          if (!rsvp) return null;
          const sessionClub = clubById.get(session.clubId);
          const isOwnerExcluded =
            sessionClub?.clubOwnerPlayerId === playerId &&
            Boolean(sessionClub?.excludeOwnerFromBilling) &&
            getRsvpGuestCount(rsvp) === 0;
          const isPaid = isOwnerExcluded || rsvp.paidStatus === 'paid';
          const isPending = !isOwnerExcluded && rsvp.paidStatus === 'pending_approval';
          const isBilled = session.feeSplitFinalized || isPaid || isPending || rsvp.feeShare > 0;
          const canReport = isSelf && !isPaid && !isPending && rsvp.feeShare > 0;

          return (
            <SessionLine
              key={rsvp.id}
              session={session}
              onOpen={onOpenSession}
              aside={
                !isBilled ? (
                  <span className="text-xs text-slate-500 dark:text-slate-400">No bill yet</span>
                ) : (
                  <>
                    <span className="block font-score text-xl text-slate-900 dark:text-white">
                      {moneyForClub(session.clubId, rsvp.feeShare)}
                    </span>
                    {isPaid ? (
                      <Badge tone="brand">{isOwnerExcluded ? 'Not billed' : 'Paid'}</Badge>
                    ) : isPending ? (
                      <Badge tone="info">Being checked</Badge>
                    ) : (
                      <Badge tone={rsvp.feeShare > 0 ? 'warning' : 'neutral'}>
                        {rsvp.feeShare > 0 ? 'Unpaid' : 'Nothing to pay'}
                      </Badge>
                    )}
                  </>
                )
              }
              actions={
                canReport ? (
                  <Button size="sm" variant="tonal" onClick={() => onReportPaid(rsvp.id)}>
                    I’ve paid this
                  </Button>
                ) : (
                  onTakeBack &&
                  session.feeSplitFinalized &&
                  hasWalletUse(rsvp) && (
                    <Button size="sm" variant="ghost" onClick={() => onTakeBack({ rsvp, session })}>
                      {takeBackLabel(rsvp)}
                    </Button>
                  )
                )
              }
            >
              <p>{session.venue}</p>
              <p>
                Whole session {moneyForClub(session.clubId, session.courtFee + session.shuttleFee)}
                {!isOwnerExcluded && rsvp.penaltyPercentApplied !== 100 &&
                  `, charged at ${rsvp.penaltyPercentApplied}%`}
              </p>
              {isOwnerExcluded ? (
                <p>The club owner plays free here</p>
              ) : isPaid ? (
                <p>
                  {describeWalletPaidMethod(rsvp.paidMethod || 'Paid', (n) => formatClubCurrency(n, sessionClub))}
                </p>
              ) : (
                isPending && <p>{rsvp.paidMethod}</p>
              )}
            </SessionLine>
          );
        })}
      </ul>
    )}
  </section>
);
