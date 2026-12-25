import React from 'react';
import type { Club, OutstandingDebtItem } from '../../types';
import {
  formatClubCurrency,
  getRsvpCashPaid,
  getRsvpWalletLedger,
  getSessionDateDisplay,
} from '../../utils/badmintonLogic';
import { ConfirmModal } from '../ui/FormControls';
import { describeTakeBack, takeBackLabel } from './walletWords';

interface TakeBackDialogProps {
  club: Club;
  bill: OutstandingDebtItem | null;
  onCancel: () => void;
  /** Resolves to whether it was saved; a failure has already been reported. */
  onConfirm: (rsvpId: string) => Promise<boolean>;
  onDone: (message: string) => void;
}

/** Undoes a pass, credit or a waiver on one bill, after saying what the member will owe. */
export const TakeBackDialog: React.FC<TakeBackDialogProps> = ({ club, bill, onCancel, onConfirm, onDone }) => {
  const money = (n: number) => formatClubCurrency(n, club);
  const owed = bill
    ? Math.max(0, getRsvpWalletLedger(bill.rsvp).grossFeeShare - getRsvpCashPaid(bill.rsvp))
    : 0;
  return (
    <ConfirmModal
      open={Boolean(bill)}
      title={bill ? `${takeBackLabel(bill.rsvp)}?` : ''}
      description={
        bill && (
          <p>
            <strong>{bill.rsvp.playerName}</strong> owes <strong>{money(owed)}</strong> for{' '}
            <strong>{bill.session.title}</strong> on {getSessionDateDisplay(bill.session.sessionDate).compactLabel}{' '}
            again. {describeTakeBack(bill.rsvp, money)}
          </p>
        )
      }
      confirmLabel={`Bill ${money(owed)} again`}
      variant="warning"
      onCancel={onCancel}
      onConfirm={async () => {
        if (!bill) return;
        if (await onConfirm(bill.rsvp.id)) onDone(`${money(owed)} is owed again`);
        onCancel();
      }}
    />
  );
};
