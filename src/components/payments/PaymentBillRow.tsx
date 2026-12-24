import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Club, OutstandingDebtItem } from '../../types';
import {
  formatClubCurrency,
  formatPartialPaidMethod,
  getClubCurrencySymbol,
  getRsvpCashPaid,
  getRsvpWalletLedger,
  getSessionDateDisplay,
  parseReportedPartialAmount,
} from '../../utils/badmintonLogic';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { collapse } from '../ui/motion';

/** What a host can do with one bill. Each is absent when the caller does not offer it. */
export interface HostBillActions {
  onReceived: () => void;
  onNotReceived: () => void;
  onRecordPart?: () => void;
  onEditAmount?: () => void;
}

interface PaymentBillRowProps {
  item: OutstandingDebtItem;
  club: Club;
  expanded: boolean;
  onToggle: () => void;
  /** Another bill (or the whole club) is being sent. */
  busy: boolean;
  /** This bill is being sent. */
  submitting: boolean;
  hostActions?: HostBillActions;
  /** Player only: reports a payment and resolves to false when it was not saved. */
  onReportPaid?: (method: string) => Promise<void>;
}

export const PaymentBillRow: React.FC<PaymentBillRowProps> = ({
  item: { rsvp, session },
  club,
  expanded,
  onToggle,
  busy,
  submitting,
  hostActions,
  onReportPaid,
}) => {
  const money = (amount: number) => formatClubCurrency(amount, club);
  const cashPaid = getRsvpCashPaid(rsvp);
  const ledger = getRsvpWalletLedger(rsvp);
  const isPending = rsvp.paidStatus === 'pending_approval';
  const isRejected = !isPending && rsvp.paidMethod === 'Rejected';
  const reportedPartial = isPending ? parseReportedPartialAmount(rsvp.paidMethod) : null;
  const canExpand = Boolean(hostActions || (rsvp.paidStatus === 'unpaid' && onReportPaid));

  const summary = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900 dark:text-white break-words">{session.title}</span>
        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
          {getSessionDateDisplay(session.sessionDate).compactLabel} at {session.venue}
        </span>
        {(cashPaid > 0 || ledger.walletCreditApplied > 0) && (
          <span className="block text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            {cashPaid > 0
              ? `${money(cashPaid)} of ${money(cashPaid + rsvp.feeShare)} already paid`
              : `${money(ledger.grossFeeShare)} less ${money(ledger.walletCreditApplied)} club credit`}
          </span>
        )}
        {isPending && (
          <span className="block text-xs font-semibold text-blue-700 dark:text-blue-300">
            {reportedPartial !== null ? `${money(reportedPartial)} being confirmed` : 'Being confirmed'}
          </span>
        )}
        {isRejected && (
          <span className="block text-xs font-semibold text-rose-700 dark:text-rose-300">
            Not received. Check your transfer.
          </span>
        )}
      </span>
      <span className="shrink-0 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
        {money(rsvp.feeShare)}
      </span>
    </>
  );

  if (!canExpand) return <li className="py-3 flex items-start gap-3">{summary}</li>;

  return (
    <li>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="w-full min-h-14 py-3 flex items-start gap-3 text-left cursor-pointer group"
      >
        {summary}
        <ChevronDown
          aria-hidden="true"
          className={`size-[18px] mt-0.5 shrink-0 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-[rotate,color] duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div variants={collapse} initial="closed" animate="open" exit="closed" className="overflow-hidden">
            <div className="inset-panel p-3.5 mb-3.5">
              {hostActions ? (
                <div className="flex flex-wrap justify-end gap-2 max-sm:[&>button]:flex-auto">
                  {hostActions.onEditAmount && (
                    <Button size="sm" disabled={busy} onClick={hostActions.onEditAmount}>
                      Edit amount
                    </Button>
                  )}
                  {hostActions.onRecordPart && (
                    <Button size="sm" disabled={busy} onClick={hostActions.onRecordPart}>
                      Record part
                    </Button>
                  )}
                  {isPending && (
                    <Button size="sm" variant="destructive" disabled={busy} onClick={hostActions.onNotReceived}>
                      Not received
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="tonal"
                    loading={submitting}
                    disabled={busy}
                    onClick={hostActions.onReceived}
                  >
                    Confirm received
                  </Button>
                </div>
              ) : (
                onReportPaid && (
                  <ReportOnePayment
                    id={rsvp.id}
                    due={rsvp.feeShare}
                    club={club}
                    busy={busy}
                    submitting={submitting}
                    onReportPaid={onReportPaid}
                  />
                )
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
};

interface ReportOnePaymentProps {
  id: string;
  due: number;
  club: Club;
  busy: boolean;
  submitting: boolean;
  onReportPaid: (method: string) => Promise<void>;
}

/** Starts at the full share; lowering the figure reports a part payment instead. */
const ReportOnePayment: React.FC<ReportOnePaymentProps> = ({ id, due, club, busy, submitting, onReportPaid }) => {
  const [input, setInput] = useState(due.toFixed(2));
  const [error, setError] = useState<string | undefined>(undefined);
  const symbol = getClubCurrencySymbol(club);
  const amount = Number(input);
  const isValid = input.trim() !== '' && Number.isFinite(amount) && amount > 0 && amount <= due + 0.004;
  const isPart = isValid && amount < due - 0.004;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        if (!isValid) {
          setError(`Enter an amount from 0.01 to ${formatClubCurrency(due, club)}.`);
          return;
        }
        void onReportPaid(isPart ? formatPartialPaidMethod(amount, club) : 'Submitted');
      }}
      className="flex flex-col sm:flex-row sm:items-start gap-2.5"
    >
      <StyledInput
        id={`report-paid-${id}`}
        label="Paid for this session"
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0.01"
        max={due}
        prefixText={symbol}
        containerClassName="flex-1"
        className={`font-mono tabular-nums font-semibold ${
          symbol.length > 2 ? 'pl-12!' : symbol.length > 1 ? 'pl-10!' : ''
        }`}
        value={input}
        error={error}
        helperText={
          isPart
            ? `${formatClubCurrency(due - amount, club)} will still be owed.`
            : 'Lower this if you only paid part of it.'
        }
        onChange={(e) => {
          setInput(e.target.value);
          if (error) setError(undefined);
        }}
      />
      <Button type="submit" variant="tonal" loading={submitting} disabled={busy} className="sm:mt-[1.5625rem]">
        {isPart ? 'Report part paid' : "I've paid this one"}
      </Button>
    </form>
  );
};
