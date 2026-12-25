import React, { useMemo, useState } from 'react';
import { Club, OutstandingDebtItem, Player } from '../types';
import type { ActionResult } from '../utils/walletLedger';
import { EditOweAmountModal, PartialPaymentModal } from './PaymentActionModals';
import { buildClubDebtGroups, combinedDebtFormatter } from './payments/clubDebtGroups';
import { PaymentDialog, type BillTarget } from './payments/PaymentDialog';

interface PaymentRequestBannerAndModalProps {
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
  onGoToLedger?: () => void;
}

export const PaymentRequestBannerAndModal: React.FC<
  PaymentRequestBannerAndModalProps
> = ({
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
  onGoToLedger,
}) => {
  const [partialPayTarget, setPartialPayTarget] = useState<BillTarget | null>(null);
  const [editOweTarget, setEditOweTarget] = useState<BillTarget | null>(null);

  const clubDebtGroups = useMemo(
    () => buildClubDebtGroups(outstandingDebts, clubs, activeClub),
    [outstandingDebts, clubs, activeClub]
  );

  const combinedMoney = combinedDebtFormatter(clubDebtGroups);

  if (!activePlayer) return null;

  return (
    <>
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
