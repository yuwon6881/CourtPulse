import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Coins, Edit3, Wallet } from 'lucide-react';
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
    currencySymbol.length > 2 ? 'pl-12' : currencySymbol.length > 1 ? 'pl-10' : '';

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
      icon={<Coins className="w-4 h-4" />}
      title="Record Partial Payment"
      description={
        rsvp
          ? `${rsvp.playerName}${sessionTitle ? ` · ${sessionTitle}` : ''}`
          : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={
              submitting ||
              !Number.isFinite(validAmount) ||
              validAmount <= 0 ||
              validAmount > remainingDue + 0.004
            }
          >
            {submitting
              ? 'Saving…'
              : Number.isFinite(validAmount) && validAmount > 0
              ? `Record ${money(Math.min(remainingDue, validAmount))} Paid`
              : 'Record Payment'}
          </Button>
        </>
      }
    >
      {rsvp && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3 text-xs">
            <div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                <span className="sm:hidden">Still owed</span><span className="hidden sm:inline">Still Owed Now</span>
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-amber-700 dark:text-amber-300">
                {money(remainingDue)}
              </span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Already Paid
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {money(priorCashPaid)}
              </span>
            </div>
          </div>

          {reportedPartial !== null && (
            <FormAlertBanner
              variant="info"
              message={`${rsvp.playerName} reported paying ${money(reportedPartial)} toward ${money(remainingDue)}. Pre-filled below for quick confirmation.`}
            />
          )}

          <StyledInput
            id="partial-pay-amount"
            label="Amount Paid Now"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            max={remainingDue}
            prefixText={currencySymbol}
            className={`font-mono tabular-nums font-semibold ${prefixPadding}`}
            placeholder={
              remainingDue > 2
                ? Math.max(1, Math.floor(remainingDue - 2)).toFixed(2)
                : remainingDue.toFixed(2)
            }
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              if (error) setError(null);
            }}
            autoFocus
            helperText={`Enter part of ${money(remainingDue)} paid (or full amount to settle).`}
          />

          <div className="space-y-1.5">
            <label htmlFor="partial-pay-method" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Method note
            </label>
            <div className="hidden sm:flex flex-wrap gap-1.5 pb-1">
              {['Cash', 'Transfer', 'PayNow', 'Partial Paid'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMethodInput(preset)}
                  className={`h-8 sm:h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    methodInput === preset
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <StyledInput
              id="partial-pay-method"
              type="text"
              maxLength={40}
              placeholder="e.g. Cash, DuitNow, PayNow"
              value={methodInput}
              onChange={(e) => setMethodInput(e.target.value)}
            />
          </div>

          {remainingAfter !== null && validAmount <= remainingDue + 0.004 && (
            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35 px-3 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {remainingAfter <= 0.004
                  ? `Total collected becomes ${money(priorCashPaid + validAmount)} — bill marked Settled.`
                  : `${money(validAmount)} added to paid (${money(priorCashPaid + validAmount)} total) · ${money(remainingAfter)} still owed.`}
              </span>
            </div>
          )}

          {error && <FormAlertBanner variant="error" message={error} />}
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
    currencySymbol.length > 2 ? 'pl-12' : currencySymbol.length > 1 ? 'pl-10' : '';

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
      icon={<Edit3 className="w-4 h-4" />}
      title="Edit Amount Owed"
      description={
        rsvp
          ? `${rsvp.playerName}${sessionTitle ? ` · ${sessionTitle}` : ''}`
          : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={submitting || !isValid}>
            {submitting ? 'Saving…' : 'Save Amount'}
          </Button>
        </>
      }
    >
      {rsvp && ledger && (
        <div className="space-y-3.5">
          {(ledger.walletCreditApplied > 0 ||
            ledger.walletPassApplied ||
            ledger.walletWaiverApplied) && (
            <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/70 px-3 py-2 text-xs text-sky-900 dark:text-sky-200 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>
                {ledger.walletCreditApplied > 0
                  ? `${money(ledger.walletCreditApplied)} club credit applied on this bill.`
                  : ledger.walletPassApplied
                  ? 'Free Session Pass applied (saving a non-zero charge for player-only returns the pass).'
                  : 'VIP waiver active (saving a non-zero charge overrides waiver for this bill).'}
              </span>
            </div>
          )}

          {showCashPaidEditor && (
            <StyledInput
              id="edit-cash-paid"
              label="Already Paid (Cash / Transfer)"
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
              helperText="Lower this (e.g. 12 → 10) if a bill was confirmed for the wrong amount."
            />
          )}

          <div className="space-y-1.5">
            <StyledInput
              id="edit-owe-remaining"
              label="Amount Still Owed"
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
                  ? `Currently ${money(initialRemaining)} remaining. Set 0 to mark settled.`
                  : 'Set > 0 to reopen an unpaid balance on this bill.'
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {initialRemaining > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setRemainingInput('0.00');
                    setRemainingEdited(true);
                  }}
                  className="text-xs sm:text-[11px] min-h-11 sm:min-h-0 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <span className="sm:hidden">Forgive balance</span>
                  <span className="hidden sm:inline">Forgive remaining ({money(initialRemaining)}) → {money(0)} owed</span>
                </button>
              ) : (
                <span />
              )}

              {!showCashPaidEditor && (
                <button
                  type="button"
                  onClick={() => setShowCashPaidEditor(true)}
                  className="text-xs sm:text-[11px] min-h-11 sm:min-h-0 font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Banknote className="w-3 h-3" />
                  <span className="sm:hidden">Edit cash paid</span>
                  <span className="hidden sm:inline">Edit paid cash too</span>
                </button>
              )}
            </div>
          </div>

          {isValid && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-950/60 px-3 py-2.5 text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  <span className="sm:hidden">Bill status</span>
                  <span className="hidden sm:inline">New bill status</span>
                </span>
                <span
                  className={`font-semibold ${
                    validRemaining <= 0.004
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <span className="sm:hidden">{validRemaining <= 0.004 ? 'Settled' : 'Unpaid'}</span>
                  <span className="hidden sm:inline">{validRemaining <= 0.004 ? 'Settled (Paid)' : `Unpaid (${money(validRemaining)} due)`}</span>
                </span>
              </div>
              <dl className="sm:hidden grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1 pt-1">
                <dt className="text-slate-500 dark:text-slate-400">Cash paid</dt>
                <dd className="text-right font-mono font-bold tabular-nums break-words">{money(validCashPaid)}</dd>
                <dt className="text-slate-500 dark:text-slate-400">Still owed</dt>
                <dd className="text-right font-mono font-bold tabular-nums break-words">{money(validRemaining)}</dd>
                <dt className="text-slate-500 dark:text-slate-400">Paid + owed</dt>
                <dd className="text-right font-mono font-bold tabular-nums break-words">{money(validCashPaid + validRemaining)}</dd>
              </dl>
              <div className="hidden sm:flex items-center justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-500 dark:text-slate-400">Cash paid + Still owed</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {money(validCashPaid)} + {money(validRemaining)} = {money(validCashPaid + validRemaining)}
                </span>
              </div>
            </div>
          )}

          {error && <FormAlertBanner variant="error" message={error} />}
        </div>
      )}
    </Modal>
  );
};
