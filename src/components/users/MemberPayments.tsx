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
import { Button } from '../ui/Button';
import { collapse, SPRING } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';
import { SectionHeader } from '../ui/PageHeader';
import type { ClubMemberSummary } from './useClubLedger';

/** What sits behind a bill's "more" button. Handlers left out hide their action. */
export interface BillActions {
  onPartPayment?: (rsvp: SessionRsvp, session: Session) => void;
  onChangeAmount?: (rsvp: SessionRsvp, session: Session) => void;
  onReject?: (rsvp: SessionRsvp) => void;
  onOpenSession?: (sessionId: string) => void;
}

interface MemberPaymentsProps extends BillActions {
  club: Club;
  summary: ClubMemberSummary;
  /** Bills picked for the button at the foot of the dialog. */
  picked: ReadonlySet<string>;
  /** Left out when bills cannot be picked one by one. */
  onPick?: (rsvpId: string) => void;
  /** A payment is being saved. */
  busy: boolean;
}

const SETTLED_PREVIEW = 3;
/** Stored labels that only repeat what the heading above the bill says. */
const PLAIN_REPORTS = ['Submitted', 'Reported Paid', 'pending'];
const DIVIDER = 'border-t border-slate-200/70 dark:border-white/6';

/** The ring in front of a bill: empty while it is open, ticked once it is picked or paid. */
const Tick: React.FC<{ state: 'open' | 'picked' | 'paid' }> = ({ state }) => (
  <span
    aria-hidden="true"
    className={`size-6 shrink-0 rounded-full inline-flex items-center justify-center transition-colors duration-150 ${
      state === 'picked'
        ? 'bg-emerald-600 text-white'
        : state === 'paid'
          ? 'bg-emerald-100 dark:bg-emerald-400/14 text-emerald-700 dark:text-emerald-300'
          : 'border-2 border-slate-300 dark:border-slate-600'
    }`}
  >
    {state === 'paid' && <Check className="size-3.5" strokeWidth={3} />}
    {state === 'picked' && (
      <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={SPRING.pop} className="inline-flex">
        <Check className="size-3.5" strokeWidth={3} />
      </motion.span>
    )}
  </span>
);

const BillText: React.FC<{ title: string; note: string; amount: string; quiet?: boolean }> = ({
  title,
  note,
  amount,
  quiet = false,
}) => (
  <>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{title}</span>
      <span className="block text-xs text-slate-600 dark:text-slate-400">{note}</span>
    </span>
    <span
      className={`shrink-0 font-mono text-slate-900 dark:text-white ${
        quiet ? 'text-sm font-semibold' : 'text-base font-bold'
      }`}
    >
      {amount}
    </span>
  </>
);

/** What one member owes this club, bill by bill, and what they have already paid. */
export const MemberPayments: React.FC<MemberPaymentsProps> = ({
  club,
  summary,
  picked,
  onPick,
  busy,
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

  // One open bill needs no picking: the button below is already about it.
  const canPick = Boolean(onPick) && debts.length > 1;

  const billRow = ({ rsvp, session }: OutstandingDebtItem) => {
    const reported = rsvp.paidStatus === 'pending_approval';
    const alreadyPaid = getRsvpCashPaid(rsvp);
    const reportedPart = reported ? parseReportedPartialAmount(rsvp.paidMethod) : null;
    const on = canPick && picked.has(rsvp.id);
    const note = [
      getSessionDateDisplay(session.sessionDate).compactLabel,
      reportedPart !== null
        ? `says they paid ${money(reportedPart)}`
        : reported && !PLAIN_REPORTS.includes(rsvp.paidMethod)
          ? describeWalletPaidMethod(rsvp.paidMethod, money)
          : '',
      alreadyPaid > 0 ? `${money(alreadyPaid)} already paid` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const items: ActionMenuItem[] = [];
    if (reported && onReject) {
      items.push({
        label: 'Not received',
        description: 'Puts it back to unpaid',
        icon: <Undo2 />,
        onSelect: () => onReject(rsvp),
      });
    }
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

    const text = <BillText title={session.title} note={note} amount={money(rsvp.feeShare)} />;
    return (
      <motion.li
        key={rsvp.id}
        variants={collapse}
        initial={false}
        animate="open"
        exit="closed"
        className="group/bill -mx-3 px-3 overflow-hidden"
      >
        <div className={`flex items-center gap-1 ${DIVIDER} group-first/bill:border-t-0`}>
          {canPick ? (
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={busy}
              onClick={() => onPick?.(rsvp.id)}
              className="min-w-0 flex-1 min-h-16 py-3 flex items-center gap-3 text-left rounded-lg cursor-pointer select-none disabled:cursor-default focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-emerald-500/35"
            >
              <Tick state={on ? 'picked' : 'open'} />
              {text}
            </button>
          ) : (
            <div className="min-w-0 flex-1 min-h-16 py-3 flex items-center gap-3">{text}</div>
          )}
          <ActionMenu label={`More for ${session.title}`} items={items} disabled={busy} className="-mr-2" />
        </div>
      </motion.li>
    );
  };

  const group = (key: 'reported' | 'unpaid', title: string, bills: OutstandingDebtItem[], description?: string) => (
    // Folds away as one piece when its last bill is settled
    <AnimatePresence initial={false} key={key}>
      {bills.length > 0 && (
        <motion.section
          key={key}
          aria-label={title}
          variants={collapse}
          initial="closed"
          animate="open"
          exit="closed"
          className="overflow-hidden -mx-3 px-3"
        >
          <div className="pt-6">
            <SectionHeader as="h3" title={title} count={bills.length} description={description} />
            <ul className="mt-1">
              <AnimatePresence initial={false}>{bills.map(billRow)}</AnimatePresence>
            </ul>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );

  const reportedBills = debts.filter((d) => d.rsvp.paidStatus === 'pending_approval');
  const unpaidBills = debts.filter((d) => d.rsvp.paidStatus !== 'pending_approval');

  return (
    <div>
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0">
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
        <div className="shrink-0 text-right">
          <p className="text-xs text-slate-600 dark:text-slate-400">Paid so far</p>
          <NumberTicker
            value={totalReceived}
            format={money}
            className="block mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {group(
        'reported',
        'Reported as paid',
        reportedBills,
        `${totalPending > 0 ? `${money(totalPending)}. ` : ''}Check it arrived, then confirm.`
      )}
      {group(
        'unpaid',
        'Unpaid',
        unpaidBills,
        canPick && picked.size === 0 ? 'Tick the ones that are paid, or settle them all below.' : undefined
      )}

      {settledBills.length > 0 && onChangeAmount && (
        <section aria-label="Paid" className="pt-6">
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
          <ul className="mt-1">
            {settled.map(({ rsvp, session }, i) => {
              const covered = isCoveredRsvp(rsvp);
              const items: ActionMenuItem[] = [
                { label: 'Change amount', icon: <Pencil />, onSelect: () => onChangeAmount(rsvp, session) },
              ];
              if (onOpenSession) {
                items.push({ label: 'Open session', icon: <ArrowUpRight />, onSelect: () => onOpenSession(session.id) });
              }
              return (
                <li key={rsvp.id} className={`min-h-15 py-2 flex items-center gap-1 ${i > 0 ? DIVIDER : ''}`}>
                  <div className="min-w-0 flex-1 flex items-center gap-3">
                    <Tick state="paid" />
                    <BillText
                      quiet
                      title={session.title}
                      note={[
                        getSessionDateDisplay(session.sessionDate).compactLabel,
                        covered ? describeWalletPaidMethod(rsvp.paidMethod, money) || 'covered' : '',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      amount={money(covered ? 0 : getRsvpCashPaid(rsvp))}
                    />
                  </div>
                  <ActionMenu label={`More for ${session.title}`} items={items} disabled={busy} className="-mr-2" />
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};
