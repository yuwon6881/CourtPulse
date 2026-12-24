import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Club, OutstandingDebtItem, Player } from '../types';
import { formatClubCurrency, getClubCurrencyCode } from '../utils/badmintonLogic';
import type { ActionResult } from '../utils/walletLedger';
import { EditOweAmountModal, PartialPaymentModal } from './PaymentActionModals';
import { buildClubDebtGroups } from './payments/clubDebtGroups';
import { PaymentDialog, type BillTarget } from './payments/PaymentDialog';
import { Button } from './ui/Button';
import { EASE_OUT } from './ui/motion';

interface PaymentRequestBannerAndModalProps {
  /** Whether the current view shows the balance summary card (the dialog works either way). */
  showSummary?: boolean;
  activeClub: Club;
  clubs: Club[];
  activePlayer: Player | null;
  outstandingDebts: OutstandingDebtItem[];
  canManageClub: boolean;
  /** Resolves to false when the report was not saved. */
  onNotifyPaymentSentAll: (
    paymentMethod?: string,
    clubId?: string
  ) => Promise<boolean>;
  onNotifyPaymentSentSingle?: (
    rsvpId: string,
    paymentMethod?: string
  ) => Promise<boolean>;
  onAcceptOrClearAll: (
    paymentMethod?: string,
    clubId?: string
  ) => Promise<boolean>;
  onAcceptOrClearSingle: (
    rsvpId: string,
    paymentMethod?: string
  ) => Promise<boolean>;
  onRejectSingle: (rsvpId: string) => Promise<boolean>;
  onRecordPartialPaymentForRsvp?: (
    rsvpId: string,
    amountPaid: number,
    method?: string
  ) => Promise<ActionResult>;
  onUpdateRsvpOweAmount?: (
    rsvpId: string,
    updates: { remainingOwed: number; cashPaidAmount?: number; paidMethod?: string }
  ) => Promise<ActionResult>;
  autoPromptOpen: boolean;
  onCloseAutoPrompt: () => void;
  onOpenPrompt: () => void;
  onGoToLedger?: () => void;
}

export const PaymentRequestBannerAndModal: React.FC<
  PaymentRequestBannerAndModalProps
> = ({
  showSummary = true,
  activeClub,
  clubs,
  activePlayer,
  outstandingDebts,
  canManageClub,
  onNotifyPaymentSentAll,
  onNotifyPaymentSentSingle,
  onAcceptOrClearAll,
  onAcceptOrClearSingle,
  onRejectSingle,
  onRecordPartialPaymentForRsvp,
  onUpdateRsvpOweAmount,
  autoPromptOpen,
  onCloseAutoPrompt,
  onOpenPrompt,
  onGoToLedger,
}) => {
  const [partialPayTarget, setPartialPayTarget] = useState<BillTarget | null>(null);
  const [editOweTarget, setEditOweTarget] = useState<BillTarget | null>(null);

  const clubDebtGroups = useMemo(
    () => buildClubDebtGroups(outstandingDebts, clubs, activeClub),
    [outstandingDebts, clubs, activeClub]
  );

  const unpaidAmount = outstandingDebts
    .filter((d) => d.rsvp.paidStatus === 'unpaid')
    .reduce((sum, item) => sum + item.rsvp.feeShare, 0);
  const pendingAmount = outstandingDebts
    .filter((d) => d.rsvp.paidStatus === 'pending_approval')
    .reduce((sum, item) => sum + item.rsvp.feeShare, 0);

  // Debts at clubs with different currencies cannot be added into one meaningful figure, so the
  // combined amounts only carry a symbol when every club owed to uses the same currency.
  const sharedCurrencyCode = (() => {
    const codes = new Set(clubDebtGroups.map((g) => getClubCurrencyCode(g.club)));
    return codes.size === 1 ? Array.from(codes)[0] : null;
  })();
  const combinedMoney = (amount: number) =>
    sharedCurrencyCode
      ? formatClubCurrency(amount, sharedCurrencyCode)
      : amount.toFixed(2);

  const allPendingVerification =
    outstandingDebts.length > 0 &&
    outstandingDebts.every((d) => d.rsvp.paidStatus === 'pending_approval');

  if (!activePlayer) return null;

  return (
    <>
      {/* What you owe, as the first card of the Sessions view */}
      <AnimatePresence initial={false}>
        {showSummary && outstandingDebts.length > 0 && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            aria-label="Outstanding session balance"
            className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 overflow-hidden"
          >
            <div
              className={`mt-2 mb-1 rounded-2xl pl-4 pr-3 sm:pl-5 py-3 flex items-center justify-between gap-3 ${
                allPendingVerification
                  ? 'bg-blue-100/60 dark:bg-blue-400/10'
                  : 'bg-amber-100/80 dark:bg-amber-400/10'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-sm font-bold ${
                    allPendingVerification
                      ? 'text-blue-950 dark:text-blue-100'
                      : 'text-amber-950 dark:text-amber-100'
                  }`}
                >
                  {allPendingVerification ? 'Waiting for confirmation' : 'You owe'}{' '}
                  <span className="font-mono tabular-nums">
                    {combinedMoney(allPendingVerification ? pendingAmount : unpaidAmount)}
                  </span>
                </p>
                <p
                  className={`text-xs truncate ${
                    allPendingVerification
                      ? 'text-blue-900/80 dark:text-blue-200/80'
                      : 'text-amber-900/85 dark:text-amber-200/80'
                  }`}
                >
                  {outstandingDebts.length} {outstandingDebts.length === 1 ? 'session' : 'sessions'}
                  {', '}
                  {clubDebtGroups.length > 1
                    ? `${clubDebtGroups.length} clubs`
                    : clubDebtGroups[0]?.isUnavailable
                    ? 'Club unavailable'
                    : clubDebtGroups[0]?.club.name || activeClub.name}
                  {pendingAmount > 0 && unpaidAmount > 0 &&
                    `, ${combinedMoney(pendingAmount)} being confirmed`}
                </p>
              </div>
              <Button
                variant={allPendingVerification ? 'secondary' : 'primary'}
                size="sm"
                onClick={onOpenPrompt}
              >
                {canManageClub ? 'Verify' : allPendingVerification ? 'Details' : 'Pay now'}
              </Button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <PaymentDialog
        open={autoPromptOpen}
        onClose={onCloseAutoPrompt}
        activePlayer={activePlayer}
        groups={clubDebtGroups}
        formatCombined={combinedMoney}
        canManageClub={canManageClub}
        onNotifyPaymentSentAll={onNotifyPaymentSentAll}
        onNotifyPaymentSentSingle={onNotifyPaymentSentSingle}
        onAcceptOrClearAll={onAcceptOrClearAll}
        onAcceptOrClearSingle={onAcceptOrClearSingle}
        onRejectSingle={onRejectSingle}
        onRecordPart={onRecordPartialPaymentForRsvp && setPartialPayTarget}
        onEditAmount={onUpdateRsvpOweAmount && setEditOweTarget}
        onGoToLedger={onGoToLedger}
      />

      {onRecordPartialPaymentForRsvp && (
        <PartialPaymentModal
          rsvp={partialPayTarget?.item.rsvp ?? null}
          club={partialPayTarget?.club ?? activeClub}
          sessionTitle={partialPayTarget?.item.session.title}
          onClose={() => setPartialPayTarget(null)}
          onConfirm={onRecordPartialPaymentForRsvp}
        />
      )}

      {onUpdateRsvpOweAmount && (
        <EditOweAmountModal
          rsvp={editOweTarget?.item.rsvp ?? null}
          club={editOweTarget?.club ?? activeClub}
          sessionTitle={editOweTarget?.item.session.title}
          onClose={() => setEditOweTarget(null)}
          onConfirm={onUpdateRsvpOweAmount}
        />
      )}
    </>
  );
};
