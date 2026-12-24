import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Check, Pencil, SplitSquareHorizontal, Undo2 } from 'lucide-react';
import type { Club, OutstandingDebtItem, Session, SessionRsvp } from '../../types';
import {
  formatClubCurrency,
  getRsvpCashPaid,
  getSessionDateDisplay,
  isCoveredRsvp,
  parseReportedPartialAmount,
} from '../../utils/badmintonLogic';
import { describeWalletPaidMethod } from '../../utils/walletPreview';
import { plural } from '../clubs/clubFormat';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { Badge } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';
import { collapse } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';
import { SectionHeader } from '../ui/PageHeader';
import type { ClubMemberSummary } from './useClubLedger';

/** Handlers left out hide their action. */
export interface BillActions {
  onConfirm?: (rsvp: SessionRsvp, session: Session) => void;
  onPartPayment?: (rsvp: SessionRsvp, session: Session) => void;
  onChangeAmount?: (rsvp: SessionRsvp, session: Session) => void;
  onReject?: (rsvp: SessionRsvp) => void;
  onOpenSession?: (sessionId: string) => void;
}

interface MemberPaymentsProps extends BillActions {
  club: Club;
  summary: ClubMemberSummary;
  /** Bill being saved, "all", or null. */
  busy: string | null;
}

const SETTLED_PREVIEW = 3;
const ROWS = 'divide-y divide-slate-200/70 dark:divide-white/6';

/** What one member owes this club, bill by bill, and what they have already paid. */
export const MemberPayments: React.FC<MemberPaymentsProps> = ({
  club,
  summary,
  busy,
  onConfirm,
  onPartPayment,
  onChangeAmount,
  onReject,
  onOpenSession,
}) => {
  const [showAllSettled, setShowAllSettled] = useState(false);
  const money = (n: number) => formatClubCurrency(n, club);
  const { debts, settledBills, totalUnpaid, totalPending, totalReceived, unpaidCount, pendingCount } = summary;
  const settled = showAllSettled ? settledBills : settledBills.slice(0, SETTLED_PREVIEW);
  const nothingOpen = debts.length === 0;
  // The figure that needs doing something about leads: what is unpaid, or else what is waiting to be checked.
  const leadsWithPending = totalUnpaid <= 0 && totalPending > 0;
  // The figure rolls down to zero as bills are settled. It only starts afresh when it changes meaning.
  const [figure, setFigure] = useState<'owed' | 'pending'>(leadsWithPending ? 'pending' : 'owed');
  const meaning = nothingOpen ? figure : leadsWithPending ? 'pending' : 'owed';
  if (meaning !== figure) setFigure(meaning);

  const billRow = ({ rsvp, session }: OutstandingDebtItem) => {
    const isPending = rsvp.paidStatus === 'pending_approval';
    const alreadyPaid = getRsvpCashPaid(rsvp);
    const reported = isPending ? parseReportedPartialAmount(rsvp.paidMethod) : null;
    const notes = [
      getSessionDateDisplay(session.sessionDate).compactLabel,
      isPending ? describeWalletPaidMethod(rsvp.paidMethod, money) : '',
      reported !== null ? `says they paid ${money(reported)}` : '',
      alreadyPaid > 0 ? `${money(alreadyPaid)} already paid` : '',
    ].filter(Boolean);

    const items: ActionMenuItem[] = [];
    if (onPartPayment) {
      items.push({
        label: 'Record part payment',
        icon: <SplitSquareHorizontal />,
        onSelect: () => onPartPayment(rsvp, session),
      });
    }
    if (onChangeAmount) {
      items.push({ label: 'Change amount owed', icon: <Pencil />, onSelect: () => onChangeAmount(rsvp, session) });
    }
    if (onOpenSession) {
      items.push({ label: 'Open session', icon: <ArrowUpRight />, onSelect: () => onOpenSession(session.id) });
    }
    if (isPending && onReject) {
      items.push({ label: 'Not received', icon: <Undo2 />, tone: 'danger', onSelect: () => onReject(rsvp) });
    }

    return (
      <motion.li
        key={rsvp.id}
        variants={collapse}
        initial={false}
        animate="open"
        exit="closed"
        className="group/bill -mx-2 px-2 overflow-hidden"
      >
        <div className="py-3.5 border-t border-slate-200/70 dark:border-white/6 group-first/bill:border-t-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{session.title}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{notes.join(', ')}</p>
            </div>
            <p className="shrink-0 text-base font-bold font-mono text-slate-900 dark:text-white">
              {money(rsvp.feeShare)}
            </p>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            {isPending ? (
              <Badge tone="info">To confirm</Badge>
            ) : (
              <Badge tone="warning">{alreadyPaid > 0 ? 'Part paid' : 'Unpaid'}</Badge>
            )}
            <div className="flex items-center gap-1 -mr-2">
              {onConfirm && (
                <Button
                  size="sm"
                  variant={debts.length === 1 ? 'primary' : 'tonal'}
                  icon={<Check />}
                  loading={busy === rsvp.id}
                  disabled={Boolean(busy)}
                  onClick={() => onConfirm(rsvp, session)}
                >
                  {isPending ? 'Confirm received' : 'Mark as paid'}
                </Button>
              )}
              <ActionMenu label={`More for ${session.title}`} items={items} disabled={Boolean(busy)} />
            </div>
          </div>
        </div>
      </motion.li>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            {leadsWithPending ? 'To confirm' : nothingOpen ? 'Nothing owed' : 'Owes'}
          </p>
          <NumberTicker
            key={meaning}
            value={leadsWithPending ? totalPending : totalUnpaid}
            format={money}
            className={`block mt-1.5 text-4xl leading-none font-score ${
              leadsWithPending
                ? 'text-blue-700 dark:text-blue-300'
                : totalUnpaid > 0
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-slate-900 dark:text-white'
            }`}
          />
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
            {nothingOpen
              ? 'Every bill is settled'
              : leadsWithPending
                ? `${plural(pendingCount, 'payment')} reported`
                : plural(unpaidCount, 'unpaid session')}
          </p>
        </div>
        <dl className="flex gap-6 text-xs">
          {totalPending > 0 && !leadsWithPending && (
            <div>
              <dt className="text-slate-600 dark:text-slate-400">To confirm</dt>
              <dd className="mt-0.5">
                <NumberTicker
                  value={totalPending}
                  format={money}
                  className="text-base font-bold font-mono text-blue-700 dark:text-blue-300"
                />
              </dd>
            </div>
          )}
          <div>
            <dt className="text-slate-600 dark:text-slate-400">Paid so far</dt>
            <dd className="mt-0.5">
              <NumberTicker
                value={totalReceived}
                format={money}
                className="text-base font-bold font-mono text-slate-900 dark:text-white"
              />
            </dd>
          </div>
        </dl>
      </div>

      {/* Folds away as one piece when the last bill is settled */}
      <AnimatePresence initial={false}>
        {!nothingOpen && (
          <motion.section
            key="open-bills"
            aria-label="Open bills"
            variants={collapse}
            initial="closed"
            animate="open"
            exit="closed"
            className="overflow-hidden -mx-2 px-2"
          >
            <SectionHeader as="h3" title="Open bills" count={debts.length} />
            <ul>
              <AnimatePresence initial={false}>{debts.map(billRow)}</AnimatePresence>
            </ul>
          </motion.section>
        )}
      </AnimatePresence>

      {settledBills.length > 0 && onChangeAmount && (
        <section aria-label="Paid">
          <SectionHeader
            as="h3"
            title="Paid"
            count={settledBills.length}
            action={
              settledBills.length > SETTLED_PREVIEW && (
                <Button size="sm" variant="ghost" className="-my-2 -mr-2" onClick={() => setShowAllSettled((v) => !v)}>
                  {showAllSettled ? 'Show fewer' : 'Show all'}
                </Button>
              )
            }
          />
          <ul className={ROWS}>
            {settled.map(({ rsvp, session }) => {
              const cash = getRsvpCashPaid(rsvp);
              const covered = isCoveredRsvp(rsvp);
              return (
                <li key={rsvp.id} className="min-h-15 py-2.5 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    {onOpenSession ? (
                      <button
                        type="button"
                        onClick={() => onOpenSession(session.id)}
                        className="max-w-full text-left text-sm font-semibold text-slate-900 dark:text-white truncate cursor-pointer hover:underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35"
                      >
                        {session.title}
                      </button>
                    ) : (
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{session.title}</p>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {getSessionDateDisplay(session.sessionDate).compactLabel}
                      {covered && `, ${describeWalletPaidMethod(rsvp.paidMethod, money) || 'covered'}`}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold font-mono text-slate-900 dark:text-white">
                    {money(covered ? 0 : cash)}
                  </p>
                  <IconButton
                    size="sm"
                    label={`Change amount for ${session.title}`}
                    disabled={Boolean(busy)}
                    onClick={() => onChangeAmount(rsvp, session)}
                    className="-mr-2"
                  >
                    <Pencil />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};
