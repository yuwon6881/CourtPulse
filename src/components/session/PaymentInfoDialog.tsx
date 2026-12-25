import React, { useId, useState } from 'react';
import { CheckCircle2, Pencil } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Club, ClubPaymentDetails, Player, Session, SessionRsvp } from '../../types';
import {
  formatClubCurrency,
  formatPartialPaidMethod,
  getClubCurrencySymbol,
  getRsvpCashPaid,
} from '../../utils/badmintonLogic';
import { buildSessionPaymentReference } from '../../utils/sessionFlowHelpers';
import { CopyAmount, CopyRow } from '../payments/CopyRow';
import { PaymentSuccess } from '../payments/PaymentSuccess';
import { Button } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { SegmentedControl, StyledInput } from '../ui/FormControls';
import { collapse } from '../ui/motion';

interface PaymentInfoProps {
  session: Session;
  club: Club;
  details: ClubPaymentDetails;
  activePlayer: Player | null;
  /** The viewer's open bill, or null when they are only looking up how to pay. */
  bill: SessionRsvp | null;
  onClose: () => void;
  /** Missing when the viewer may not change the club's payment details. */
  onSaveDetails?: (details: ClubPaymentDetails) => Promise<void>;
  /** Resolves to false when the report was not saved. */
  onReportPaid?: (rsvpId: string, method: string) => Promise<boolean>;
}

const FORM_ID = 'session-payment-details';

const DetailsForm: React.FC<{
  details: ClubPaymentDetails;
  onSave: (details: ClubPaymentDetails) => Promise<void>;
  onSaving: (saving: boolean) => void;
}> = ({ details, onSave, onSaving }) => {
  const [recipient, setRecipient] = useState(details.recipientName);
  const [phone, setPhone] = useState(details.phoneNumber);
  const [bankName, setBankName] = useState(details.bankName);
  const [bankAccount, setBankAccount] = useState(details.bankAccountNumber);
  const [notes, setNotes] = useState(details.paymentNotes);
  const [errors, setErrors] = useState<{
    recipient?: string;
    phone?: string;
    bankName?: string;
    bankAccount?: string;
  }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (!recipient.trim()) found.recipient = 'Enter who receives the money.';
    if (!phone.trim()) found.phone = 'Enter a PayNow or mobile number.';
    if (!bankName.trim()) found.bankName = 'Enter the bank.';
    if (!bankAccount.trim()) found.bankAccount = 'Enter the account number.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSaving(true);
    try {
      await onSave({
        recipientName: recipient.trim(),
        phoneNumber: phone.trim(),
        bankName: bankName.trim(),
        bankAccountNumber: bankAccount.trim(),
        paymentNotes: notes.trim() || 'Include your name & session date in transfer reference',
      });
    } finally {
      onSaving(false);
    }
  };

  return (
    <form id={FORM_ID} noValidate onSubmit={submit} className="space-y-4">
      <StyledInput
        label="Recipient"
        maxLength={60}
        placeholder="Alex Tan"
        value={recipient}
        error={errors.recipient}
        onChange={(e) => {
          setRecipient(e.target.value);
          setErrors((prev) => ({ ...prev, recipient: undefined }));
        }}
      />
      <StyledInput
        label="PayNow or mobile number"
        maxLength={40}
        inputMode="tel"
        placeholder="+65 9123 4567"
        value={phone}
        error={errors.phone}
        onChange={(e) => {
          setPhone(e.target.value);
          setErrors((prev) => ({ ...prev, phone: undefined }));
        }}
        className="font-mono"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <StyledInput
          label="Bank"
          maxLength={40}
          placeholder="DBS"
          value={bankName}
          error={errors.bankName}
          onChange={(e) => {
            setBankName(e.target.value);
            setErrors((prev) => ({ ...prev, bankName: undefined }));
          }}
        />
        <StyledInput
          label="Account number"
          maxLength={40}
          placeholder="018-902341-2"
          value={bankAccount}
          error={errors.bankAccount}
          onChange={(e) => {
            setBankAccount(e.target.value);
            setErrors((prev) => ({ ...prev, bankAccount: undefined }));
          }}
          className="font-mono"
        />
      </div>
      <StyledInput
        label="Note for players"
        maxLength={80}
        placeholder="Include your name and the session date"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
    </form>
  );
};

const PaymentInfo: React.FC<PaymentInfoProps & { titleId: string }> = ({
  session,
  club,
  details,
  activePlayer,
  bill,
  titleId,
  onClose,
  onSaveDetails,
  onReportPaid,
}) => {
  const [editing, setEditing] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [mode, setMode] = useState<'full' | 'partial'>('full');
  const [partial, setPartial] = useState('');
  const [partialError, setPartialError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reported, setReported] = useState<string | null>(null);

  const money = (amount: number) => formatClubCurrency(amount, club);
  const symbol = getClubCurrencySymbol(club);
  const due = bill?.feeShare ?? 0;
  const alreadyPaid = bill ? getRsvpCashPaid(bill) : 0;
  const open = Boolean(activePlayer && bill && bill.paidStatus === 'unpaid' && due > 0);

  const phone = details.phoneNumber?.trim();
  const bankName = details.bankName?.trim();
  const bankAccount = details.bankAccountNumber?.trim();

  const report = async () => {
    if (!bill || !onReportPaid || submitting) return;
    let method = 'Submitted';
    let amount = due;
    if (mode === 'partial') {
      const parsed = Number(partial);
      if (!partial.trim() || !Number.isFinite(parsed) || parsed <= 0 || parsed > due + 0.004) {
        setPartialError(`Enter an amount from 0.01 to ${money(due)}.`);
        return;
      }
      amount = Number(parsed.toFixed(2));
      if (amount < due - 0.004) method = formatPartialPaidMethod(amount, club);
    }
    setPartialError(null);
    setSubmitting(true);
    try {
      if (await onReportPaid(bill.id, method)) {
        setReported(
          amount < due - 0.004
            ? `${money(amount)} of ${money(due)} reported. ${details.recipientName} will confirm it.`
            : `${details.recipientName} will confirm your ${money(due)} when it arrives.`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (reported) {
    return (
      <>
        <DialogHeader title="Payment reported" titleId={titleId} onClose={onClose} />
        <DialogBody>
          <PaymentSuccess title="Thanks, that is sent" message={reported} />
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </>
    );
  }

  if (editing && onSaveDetails) {
    return (
      <>
        <DialogHeader title="Payment details" titleId={titleId} description={club.name} onClose={onClose} />
        <DialogBody>
          <DetailsForm
            details={details}
            onSaving={setSavingDetails}
            onSave={async (next) => {
              await onSaveDetails(next);
              setEditing(false);
            }}
          />
        </DialogBody>
        <DialogFooter>
          <Button disabled={savingDetails} onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={savingDetails}>
            Save details
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogHeader
        title={open ? 'Pay your share' : 'How to pay'}
        titleId={titleId}
        description={open ? session.title : club.name}
        onClose={onClose}
      />
      <DialogBody>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {open ? 'To' : 'Transfer to'}{' '}
          <span className="font-semibold text-slate-900 dark:text-white">{details.recipientName}</span>
        </p>
        {open && <CopyAmount display={money(due)} value={due.toFixed(2)} />}
        {open && alreadyPaid > 0 && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {money(alreadyPaid)} already confirmed; this is what is left.
          </p>
        )}

        {(phone || bankName || bankAccount || activePlayer) && (
          <div className="inset-panel overflow-hidden divide-y divide-slate-200/80 dark:divide-white/7">
            {phone && <CopyRow label="PayNow or mobile" value={phone} />}
            {bankAccount ? (
              <CopyRow label={bankName || 'Bank account'} value={bankAccount} />
            ) : (
              bankName && <CopyRow label="Bank" value={bankName} />
            )}
            {activePlayer && (
              <CopyRow label="Reference" value={buildSessionPaymentReference(activePlayer.name, session)} />
            )}
          </div>
        )}

        {details.paymentNotes ? (
          <p className="text-xs text-slate-600 dark:text-slate-400 text-pretty break-words">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Note from the club:</span>{' '}
            {details.paymentNotes}
          </p>
        ) : (
          !phone &&
          !bankName &&
          !bankAccount && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {details.recipientName} has not added a number or bank account yet. Ask how to pay.
            </p>
          )
        )}

        {open && onReportPaid && (
          <div className="space-y-3 pt-1">
            <SegmentedControl
              fullWidth
              options={[
                { value: 'full', label: 'I paid all of it' },
                { value: 'partial', label: 'I paid part of it' },
              ]}
              value={mode}
              onChange={(next) => {
                setMode(next);
                setPartialError(null);
              }}
            />
            <AnimatePresence initial={false}>
              {mode === 'partial' && (
                <motion.div
                  key="part"
                  variants={collapse}
                  initial="closed"
                  animate="open"
                  exit="closed"
                  className="overflow-hidden -mx-1 px-1 -mt-3"
                >
                  <StyledInput
                    containerClassName="pt-3"
                    label="Amount you sent"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    max={due}
                    prefixText={symbol}
                    className="font-mono"
                    value={partial}
                    onChange={(e) => {
                      setPartial(e.target.value);
                      setPartialError(null);
                    }}
                    error={partialError || undefined}
                    helperText={`Out of ${money(due)}.`}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        {onSaveDetails && (
          <Button icon={<Pencil />} onClick={() => setEditing(true)} className="sm:mr-auto">
            Edit details
          </Button>
        )}
        {open && onReportPaid ? (
          <Button variant="primary" icon={<CheckCircle2 />} loading={submitting} onClick={() => void report()}>
            {mode === 'partial' ? 'Report part paid' : `I've paid ${money(due)}`}
          </Button>
        ) : (
          <Button onClick={onClose}>Done</Button>
        )}
      </DialogFooter>
    </>
  );
};

/** Where to send the money for a session and, with an open bill, the button that says it is sent. */
export const PaymentInfoDialog: React.FC<PaymentInfoProps & { open: boolean }> = ({ open, ...props }) => {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={props.onClose} labelledBy={titleId}>
      <PaymentInfo {...props} titleId={titleId} />
    </Dialog>
  );
};
