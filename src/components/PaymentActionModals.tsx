import React, { useEffect, useState } from 'react';
import type { Club, SessionRsvp } from '../types';
import {
  formatClubCurrency,
  getClubCurrencySymbol,
  getRsvpCashPaid,
  getRsvpWalletLedger,
  parseReportedPartialAmount,
} from '../utils/badmintonLogic';
import { clampMoney, type ActionResult } from '../utils/walletLedger';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { FormAlertBanner, StyledInput } from './ui/FormControls';

/** One figure in the summary at the top or bottom of these dialogs. */
const Figure: React.FC<{ label: string; value: string; tone?: string }> = ({
  label,
  value,
  tone = 'text-slate-900 dark:text-white',
}) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className={`font-score text-2xl break-all ${tone}`}>{value}</dd>
  </div>
);

interface PartialPaymentModalProps {
  rsvp: SessionRsvp | null;
  club: Club;
  sessionTitle?: string;
  onClose: () => void;
  onConfirm: (
    rsvpId: string,
    amountPaid: number,
    method: string
  ) => Promise<ActionResult>;
}

export const PartialPaymentModal: React.FC<PartialPaymentModalProps> = ({
  rsvp,
  club,
  sessionTitle,
  onClose,
  onConfirm,
}) => {
  const [amountInput, setAmountInput] = useState('');
  const [methodInput, setMethodInput] = useState('Partial Paid');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const money = (amount: number) => formatClubCurrency(amount, club);
  const currencySymbol = getClubCurrencySymbol(club);
  const prefixPadding =
    currencySymbol.length > 2 ? 'pl-12!' : currencySymbol.length > 1 ? 'pl-10!' : '';

  const remainingDue = rsvp ? Math.max(0, Number(rsvp.feeShare || 0)) : 0;
  const priorCashPaid = rsvp ? getRsvpCashPaid(rsvp) : 0;
  const reportedPartial = rsvp ? parseReportedPartialAmount(rsvp.paidMethod) : null;

  useEffect(() => {
    if (!rsvp) return;
    const prefill =
      reportedPartial !== null && reportedPartial > 0
        ? Math.min(remainingDue, reportedPartial).toFixed(2)
        : '';
    setAmountInput(prefill);
    setMethodInput(
      rsvp.paidStatus === 'pending_approval' &&
        rsvp.paidMethod &&
        !['Submitted', 'Reported Paid', 'pending', 'Rejected'].includes(rsvp.paidMethod) &&
        !/^Partial\s*\(/i.test(rsvp.paidMethod)
        ? rsvp.paidMethod
        : 'Partial Paid'
    );
    setSubmitting(false);
    setError(null);
  }, [rsvp?.id]);

  const parsedAmount = Number(amountInput);
  const validAmount =
    amountInput.trim() !== '' && Number.isFinite(parsedAmount)
      ? clampMoney(parsedAmount)
      : NaN;
  const remainingAfter =
    Number.isFinite(validAmount) && validAmount > 0
      ? Math.max(0, Number((remainingDue - validAmount).toFixed(2)))
      : null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!rsvp || submitting) return;
    if (!Number.isFinite(validAmount) || validAmount <= 0) {
      setError('Enter a payment amount greater than 0.');
      return;
    }
    if (validAmount > remainingDue + 0.004) {
      setError(`Amount cannot exceed the remaining balance of ${money(remainingDue)}.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await onConfirm(
        rsvp.id,
        Math.min(remainingDue, validAmount),
        methodInput.trim() || 'Partial Paid'
      );
      if (res.ok) {
        onClose();
      } else {
        setError(res.reason);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(rsvp)}
      onClose={onClose}
      onSubmit={handleSubmit}
      title="Record a part payment"
      description={
        rsvp
          ? `${rsvp.playerName}${sessionTitle ? `, ${sessionTitle}` : ''}`
          : undefined
      }
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            loading={submitting}
            disabled={
              !Number.isFinite(validAmount) ||
              validAmount <= 0 ||
              validAmount > remainingDue + 0.004
            }
          >
            {Number.isFinite(validAmount) && validAmount > 0
              ? `Record ${money(Math.min(remainingDue, validAmount))} paid`
              : 'Record payment'}
          </Button>
        </>
      }
    >
      {rsvp && (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-4">
            <Figure label="Still owed" value={money(remainingDue)} tone="text-amber-700 dark:text-amber-300" />
            <Figure label="Already paid" value={money(priorCashPaid)} />
          </dl>

          {reportedPartial !== null && (
            <FormAlertBanner
              variant="info"
              message={`${rsvp.playerName} says they paid ${money(reportedPartial)} of ${money(remainingDue)}. Check it arrived, then record it.`}
            />
          )}

          <StyledInput
            id="partial-pay-amount"
            label="Paid now"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            max={remainingDue}
            prefixText={currencySymbol}
            className={`font-mono tabular-nums font-semibold ${prefixPadding}`}
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              if (error) setError(null);
            }}
            autoFocus
            helperText={
              remainingAfter !== null && validAmount <= remainingDue + 0.004
                ? remainingAfter <= 0.004
                  ? `That settles the bill: ${money(priorCashPaid + validAmount)} paid in total.`
                  : `${money(remainingAfter)} will still be owed.`
                : `Any amount up to ${money(remainingDue)}.`
            }
          />

          <div className="space-y-2">
            <StyledInput
              id="partial-pay-method"
              label="How it was paid"
              type="text"
              maxLength={40}
              placeholder="Cash, DuitNow, PayNow"
              value={methodInput}
              onChange={(e) => setMethodInput(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              {['Cash', 'Transfer', 'PayNow', 'Partial Paid'].map((preset) => (
                <Button
                  key={preset}
                  size="sm"
                  variant={methodInput === preset ? 'tonal' : 'secondary'}
                  aria-pressed={methodInput === preset}
                  onClick={() => setMethodInput(preset)}
                >
                  {preset}
                </Button>
              ))}
            </div>
          </div>

          <FormAlertBanner variant="error" message={error} />
        </div>
      )}
    </Modal>
  );
};

interface EditOweAmountModalProps {
  rsvp: SessionRsvp | null;
  club: Club;
  sessionTitle?: string;
  onClose: () => void;
  onConfirm: (
    rsvpId: string,
    updates: {
      remainingOwed: number;
      cashPaidAmount?: number;
      paidMethod?: string;
    }
  ) => Promise<ActionResult>;
}

export const EditOweAmountModal: React.FC<EditOweAmountModalProps> = ({
  rsvp,
  club,
  sessionTitle,
  onClose,
  onConfirm,
}) => {
  const [remainingInput, setRemainingInput] = useState('0.00');
  const [cashPaidInput, setCashPaidInput] = useState('0.00');
  const [remainingEdited, setRemainingEdited] = useState(false);
  const [showCashPaidEditor, setShowCashPaidEditor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const money = (amount: number) => formatClubCurrency(amount, club);
  const currencySymbol = getClubCurrencySymbol(club);
  const prefixPadding =
    currencySymbol.length > 2 ? 'pl-12!' : currencySymbol.length > 1 ? 'pl-10!' : '';

  const initialCashPaid = rsvp ? getRsvpCashPaid(rsvp) : 0;
  const initialRemaining = rsvp
    ? rsvp.paidStatus === 'paid'
      ? 0
      : Math.max(0, Number(rsvp.feeShare || 0))
    : 0;
  const initialTotalCash = initialCashPaid + initialRemaining;
  const ledger = rsvp ? getRsvpWalletLedger(rsvp) : null;

  useEffect(() => {
    if (!rsvp) return;
    const paid = getRsvpCashPaid(rsvp);
    const rem =
      rsvp.paidStatus === 'paid' ? 0 : Math.max(0, Number(rsvp.feeShare || 0));
    setCashPaidInput(paid.toFixed(2));
    setRemainingInput(rem.toFixed(2));
    setRemainingEdited(false);
    setShowCashPaidEditor(paid > 0.004 || rsvp.paidStatus === 'paid');
    setSubmitting(false);
    setError(null);
  }, [rsvp?.id]);

  const parsedRemaining = Number(remainingInput);
  const parsedCashPaid = Number(cashPaidInput);
  const validRemaining =
    remainingInput.trim() !== '' && Number.isFinite(parsedRemaining)
      ? clampMoney(parsedRemaining)
      : NaN;
  const validCashPaid =
    cashPaidInput.trim() !== '' && Number.isFinite(parsedCashPaid)
      ? clampMoney(parsedCashPaid)
      : NaN;

  const isValid =
    Number.isFinite(validRemaining) &&
    validRemaining >= 0 &&
    Number.isFinite(validCashPaid) &&
    validCashPaid >= 0 &&
    validRemaining + validCashPaid + (ledger?.walletCreditApplied ?? 0) <= 100000;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!rsvp || submitting) return;
    if (!isValid) {
      setError('Enter valid non-negative amounts within the 100,000 limit.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await onConfirm(rsvp.id, {
        remainingOwed: validRemaining,
        cashPaidAmount:
          showCashPaidEditor || validCashPaid > 0.004 || typeof rsvp.cashPaidAmount === 'number'
            ? validCashPaid
            : undefined,
      });
      if (res.ok) {
        onClose();
      } else {
        setError(res.reason);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(rsvp)}
      onClose={onClose}
      onSubmit={handleSubmit}
      title="Edit amount owed"
      description={
        rsvp
          ? `${rsvp.playerName}${sessionTitle ? `, ${sessionTitle}` : ''}`
          : undefined
      }
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={submitting} disabled={!isValid}>
            Save amount
          </Button>
        </>
      }
    >
      {rsvp && ledger && (
        <div className="space-y-5">
          {(ledger.walletCreditApplied > 0 ||
            ledger.walletPassApplied ||
            ledger.walletWaiverApplied) && (
            <FormAlertBanner
              variant="info"
              message={
                ledger.walletCreditApplied > 0
                  ? `${money(ledger.walletCreditApplied)} of club credit already went towards this bill.`
                  : ledger.walletPassApplied
                  ? 'A free session covers this bill. If you charge a player who came alone, they get it back.'
                  : "This player's fees are waived. An amount above zero overrides that for this bill."
              }
            />
          )}

          {showCashPaidEditor && (
            <StyledInput
              id="edit-cash-paid"
              label="Already paid (cash or transfer)"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max={100000}
              prefixText={currencySymbol}
              className={`font-mono tabular-nums font-semibold ${prefixPadding}`}
              value={cashPaidInput}
              onChange={(e) => {
                const raw = e.target.value;
                setCashPaidInput(raw);
                if (!remainingEdited && raw.trim() !== '') {
                  const num = Number(raw);
                  if (Number.isFinite(num) && num >= 0) {
                    const nextRem = Math.max(0, Number((initialTotalCash - num).toFixed(2)));
                    setRemainingInput(nextRem.toFixed(2));
                  }
                }
                if (error) setError(null);
              }}
              helperText="Lower this if a payment was confirmed for too much."
            />
          )}

          <div>
            <StyledInput
              id="edit-owe-remaining"
              label="Still owed"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max={100000}
              prefixText={currencySymbol}
              className={`font-mono tabular-nums font-semibold ${prefixPadding}`}
              value={remainingInput}
              onChange={(e) => {
                setRemainingInput(e.target.value);
                setRemainingEdited(true);
                if (error) setError(null);
              }}
              autoFocus={!showCashPaidEditor}
              helperText={
                initialRemaining > 0
                  ? `${money(initialRemaining)} right now. Zero settles the bill.`
                  : 'Settled right now. An amount above zero reopens the bill.'
              }
            />
            <div className="flex flex-wrap items-center gap-1 -ml-3 mt-1">
              {initialRemaining > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setRemainingInput('0.00');
                    setRemainingEdited(true);
                  }}
                >
                  Waive what&apos;s left
                </Button>
              )}
              {!showCashPaidEditor && (
                <Button size="sm" variant="ghost" onClick={() => setShowCashPaidEditor(true)}>
                  Edit what was paid
                </Button>
              )}
            </div>
          </div>

          {isValid && (
            <dl className="inset-panel p-4 grid grid-cols-2 gap-4">
              <Figure label="Paid" value={money(validCashPaid)} />
              <Figure
                label={validRemaining <= 0.004 ? 'Owed (settled)' : 'Owed'}
                value={money(validRemaining)}
                tone={
                  validRemaining <= 0.004
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }
              />
            </dl>
          )}

          <FormAlertBanner variant="error" message={error} />
        </div>
      )}
    </Modal>
  );
};
