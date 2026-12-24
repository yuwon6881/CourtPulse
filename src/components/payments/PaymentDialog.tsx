import React, { useEffect, useId, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import type { OutstandingDebtItem, Player } from '../../types';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { Button } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { FormAlertBanner } from '../ui/FormControls';
import { hapticTap } from '../ui/motion';
import type { ClubDebtGroup } from './clubDebtGroups';
import { PaymentBillRow } from './PaymentBillRow';
import { PaymentClubPicker } from './PaymentClubPicker';
import { PaymentInstructions, UnavailableClub } from './PaymentInstructions';
import { PaymentSuccess } from './PaymentSuccess';

/** How long the confirmation stays before the dialog closes itself. */
const SUCCESS_MS = 1500;

export interface BillTarget {
  item: OutstandingDebtItem;
  club: ClubDebtGroup['club'];
}

interface PaymentDialogProps {
  open: boolean;
  onClose: () => void;
  activePlayer: Player;
  groups: ClubDebtGroup[];
  /** Formats a total across clubs: with a symbol only when they share a currency. */
  formatCombined: (amount: number) => string;
  canManageClub: boolean;
  onNotifyPaymentSentAll: (paymentMethod?: string, clubId?: string) => Promise<boolean>;
  onNotifyPaymentSentSingle?: (rsvpId: string, paymentMethod?: string) => Promise<boolean>;
  onAcceptOrClearAll: (paymentMethod?: string, clubId?: string) => Promise<boolean>;
  onAcceptOrClearSingle: (rsvpId: string, paymentMethod?: string) => Promise<boolean>;
  onRejectSingle: (rsvpId: string) => Promise<boolean>;
  onRecordPart?: (target: BillTarget) => void;
  onEditAmount?: (target: BillTarget) => void;
  onGoToLedger?: () => void;
}

/** How much, to whom and how: then one button to say it is done. */
export const PaymentDialog: React.FC<PaymentDialogProps> = ({
  open,
  onClose,
  activePlayer,
  groups,
  formatCombined,
  canManageClub,
  onNotifyPaymentSentAll,
  onNotifyPaymentSentSingle,
  onAcceptOrClearAll,
  onAcceptOrClearSingle,
  onRejectSingle,
  onRecordPart,
  onEditAmount,
  onGoToLedger,
}) => {
  const titleId = useId();
  const [selectedClubId, setSelectedClubId] = useState('');
  const [expandedBillId, setExpandedBillId] = useState<string | null>(null);
  /** The club being settled, held still so its bills do not vanish before the confirmation shows. */
  const [submittingGroup, setSubmittingGroup] = useState<ClubDebtGroup | null>(null);
  const isSubmitting = submittingGroup !== null;
  const [submittingRsvpId, setSubmittingRsvpId] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ title: string; message: string; minHeight?: number } | null>(null);
  const [switchedNotice, setSwitchedNotice] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const successTimerRef = useRef<number | null>(null);

  const group = submittingGroup ?? (groups.find((g) => g.club.id === selectedClubId) || groups[0] || null);

  const clearSuccessTimer = () => {
    if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    successTimerRef.current = null;
  };
  useEffect(() => clearSuccessTimer, []);

  // A fresh start each time it opens; closing early must not leave a timer that closes the next one.
  useEffect(() => {
    clearSuccessTimer();
    if (!open) return;
    setSuccess(null);
    setSwitchedNotice(null);
    setExpandedBillId(null);
  }, [open]);

  useEffect(() => {
    if (open && groups.length > 0 && !groups.some((g) => g.club.id === selectedClubId)) {
      setSelectedClubId(groups[0].club.id);
    }
  }, [open, groups, selectedClubId]);

  // Escape folds an open bill first; the dialog's own handler steps aside while one is open.
  useEffect(() => {
    if (!open || !expandedBillId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setExpandedBillId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, expandedBillId]);

  const runForBill = async (rsvpId: string, action: () => Promise<unknown>) => {
    if (isSubmitting || submittingRsvpId) return;
    setSubmittingRsvpId(rsvpId);
    try {
      await action();
    } finally {
      setSubmittingRsvpId(null);
    }
  };

  const handlePrimaryAction = async () => {
    if (!group || isSubmitting || group.debts.length === 0 || group.isUnavailable) return;
    const minHeight = contentRef.current?.offsetHeight;
    setSubmittingGroup(group);
    try {
      const { club, paymentDetails } = group;
      const settled = formatClubCurrency(
        !canManageClub && group.unpaidAmount > 0 ? group.unpaidAmount : group.totalAmount,
        club
      );

      if (canManageClub) {
        // A failure has already been reported; the bills that were not saved are still listed.
        if (!(await onAcceptOrClearAll('Received', club.id))) return;
        setSuccess({ title: `${settled} received`, message: `Marked as paid for ${club.name}.`, minHeight });
      } else {
        if (!(await onNotifyPaymentSentAll('Submitted', club.id))) return;
        const nextGroup = groups.find(
          (g) => g.club.id !== club.id && g.unpaidAmount > 0 && !g.isUnavailable
        );
        if (nextGroup) {
          setSwitchedNotice(
            `${settled} to ${paymentDetails.recipientName} is being confirmed. Next: ${nextGroup.club.name}.`
          );
          setExpandedBillId(null);
          setSelectedClubId(nextGroup.club.id);
          return;
        }
        setSuccess({
          title: `${settled} sent`,
          message: `${paymentDetails.recipientName} will confirm it once it arrives.`,
          minHeight,
        });
      }
      hapticTap([10, 40, 14]);
      clearSuccessTimer();
      successTimerRef.current = window.setTimeout(() => {
        successTimerRef.current = null;
        onClose();
      }, SUCCESS_MS);
    } finally {
      setSubmittingGroup(null);
    }
  };

  const hasUnpaid = Boolean(group && group.unpaidAmount > 0);
  const recipient = group?.paymentDetails.recipientName ?? '';
  const title = success
    ? ''
    : !group
    ? 'Payments'
    : canManageClub
    ? 'Confirm payments'
    : hasUnpaid
    ? 'Pay your share'
    : 'Payment sent';

  return (
    <Dialog open={open} onClose={onClose} label="Payment" labelledBy={title ? titleId : undefined}>
      {success ? (
        <PaymentSuccess {...success} />
      ) : (
        <div ref={contentRef} className="flex flex-col min-h-0">
          <DialogHeader title={title} titleId={titleId} onClose={onClose} />
          {!group ? (
            <DialogBody className="pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <EmptyState
                size="inline"
                title="You're all paid up"
                action={
                  onGoToLedger && (
                    <Button
                      onClick={() => {
                        onClose();
                        onGoToLedger();
                      }}
                    >
                      View all payments
                    </Button>
                  )
                }
              >
                Your share shows up here after a host finalizes a session.
              </EmptyState>
            </DialogBody>
          ) : (
            <>
              <DialogBody className="space-y-5">
                <FormAlertBanner
                  variant="success"
                  message={switchedNotice}
                  onDismiss={() => setSwitchedNotice(null)}
                />
                {groups.length > 1 && (
                  <PaymentClubPicker
                    groups={groups}
                    selectedClubId={group.club.id}
                    totalLabel={formatCombined(groups.reduce((sum, g) => sum + g.totalAmount, 0))}
                    onSelect={(clubId) => {
                      setSelectedClubId(clubId);
                      setExpandedBillId(null);
                    }}
                  />
                )}

                {group.isUnavailable ? (
                  <UnavailableClub group={group} />
                ) : (
                  <PaymentInstructions group={group} playerName={activePlayer.name} hostView={canManageClub} />
                )}

                <section aria-labelledby={`${titleId}-bills`}>
                  <h3
                    id={`${titleId}-bills`}
                    className="text-sm font-bold text-slate-900 dark:text-white font-display"
                  >
                    {group.debts.length === 1 ? 'For this session' : `For these ${group.debts.length} sessions`}
                  </h3>
                  {!canManageClub && hasUnpaid && !group.isUnavailable && onNotifyPaymentSentSingle && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {group.debts.length === 1
                        ? 'Only paid part of it? Open the session to say how much.'
                        : 'Paid just one, or part of one? Open it to say so.'}
                    </p>
                  )}
                  <ul className="mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
                    {group.debts.map((item) => {
                      const { rsvp } = item;
                      const target = { item, club: group.club };
                      return (
                        <PaymentBillRow
                          key={rsvp.id}
                          item={item}
                          club={group.club}
                          expanded={expandedBillId === rsvp.id}
                          onToggle={() => setExpandedBillId((prev) => (prev === rsvp.id ? null : rsvp.id))}
                          busy={isSubmitting || submittingRsvpId !== null}
                          submitting={submittingRsvpId === rsvp.id}
                          hostActions={
                            canManageClub
                              ? {
                                  onReceived: () =>
                                    void runForBill(rsvp.id, () => onAcceptOrClearSingle(rsvp.id, 'Received')),
                                  onNotReceived: () => void runForBill(rsvp.id, () => onRejectSingle(rsvp.id)),
                                  onRecordPart: onRecordPart && (() => onRecordPart(target)),
                                  onEditAmount: onEditAmount && (() => onEditAmount(target)),
                                }
                              : undefined
                          }
                          onReportPaid={
                            !canManageClub && !group.isUnavailable && onNotifyPaymentSentSingle
                              ? (method) =>
                                  runForBill(rsvp.id, async () => {
                                    if (await onNotifyPaymentSentSingle(rsvp.id, method)) setExpandedBillId(null);
                                  })
                              : undefined
                          }
                        />
                      );
                    })}
                  </ul>
                </section>
              </DialogBody>

              {!group.isUnavailable && (
                <DialogFooter className="flex-col! items-stretch! gap-1.5!">
                  {canManageClub || hasUnpaid ? (
                    <Button
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={isSubmitting}
                      disabled={submittingRsvpId !== null}
                      onClick={() => void handlePrimaryAction()}
                      className="flex-none!"
                    >
                      {canManageClub
                        ? `Confirm ${formatClubCurrency(group.totalAmount, group.club)} received`
                        : `I've paid ${formatClubCurrency(group.unpaidAmount, group.club)}`}
                    </Button>
                  ) : (
                    <p className="min-h-11 flex items-center justify-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300">
                      <Clock className="size-[18px]" aria-hidden="true" />
                      Waiting for {recipient} to confirm
                    </p>
                  )}
                  {!canManageClub && hasUnpaid && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                      {recipient} will confirm once it arrives.
                    </p>
                  )}
                </DialogFooter>
              )}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
};
