import type { SessionRsvp } from '../../types';

interface OpenBill {
  rsvp: SessionRsvp;
}

export interface PaymentTargets<T extends OpenBill = OpenBill> {
  /** The bills the footer's button settles. */
  bills: T[];
  total: number;
  /** Nothing was picked, so the button stands for every open bill. */
  everything: boolean;
  /** Every one of these was reported by the player, so the owner confirms rather than marks. */
  allReported: boolean;
  /** These can also be turned down in one go: one report, or all of them. */
  canReject: boolean;
}

/** What the button under a list of open bills applies to: the picked ones, or all of them when none is picked. */
export function resolvePaymentTargets<T extends OpenBill>(
  debts: T[],
  picked: ReadonlySet<string>
): PaymentTargets<T> {
  const chosen = debts.filter((d) => picked.has(d.rsvp.id));
  const bills = chosen.length > 0 ? chosen : debts;
  const reported = debts.filter((d) => d.rsvp.paidStatus === 'pending_approval').length;
  const allReported = bills.length > 0 && bills.every((d) => d.rsvp.paidStatus === 'pending_approval');
  return {
    bills,
    total: Math.round(bills.reduce((sum, d) => sum + d.rsvp.feeShare, 0) * 100) / 100,
    everything: bills.length === debts.length,
    allReported,
    canReject: allReported && (bills.length === 1 || bills.length === reported),
  };
}

/** The words on the button. The amount is shown beside them. */
export function paymentButtonLabel({ bills, everything, allReported }: PaymentTargets): string {
  const count = bills.length;
  if (count === 1) return allReported ? 'Confirm received' : 'Mark as paid';
  if (allReported) return everything ? `Confirm all ${count}` : `Confirm ${count} received`;
  return everything ? `Mark all ${count} as paid` : `Mark ${count} as paid`;
}
