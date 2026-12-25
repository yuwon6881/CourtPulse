import React, { useEffect, useId, useState } from 'react';
import type { Club, ClubPaymentDetails, ClubVisibility, Player } from '../../types';
import {
  CLUB_CURRENCY_OPTIONS,
  formatClubPaymentInfo,
  validateClubPaymentDetails,
} from '../../utils/badmintonLogic';
import { COMMON_CLUB_TIMEZONES, DEFAULT_CLUB_TIMEZONE } from '../../utils/clubTime';
import { Button } from '../ui/Button';
import { FormAlertBanner, StyledInput, StyledSelect } from '../ui/FormControls';
import { Modal } from '../ui/Modal';
import { numberOr } from '../ui/numberText';
import { VisibilityChoice } from './VisibilityChoice';

export interface NewClubData {
  name: string;
  description: string;
  paymentInfo: string;
  paymentDetails?: ClubPaymentDetails;
  freeCancelHours: number;
  lockCancelHours: number;
  lateCancelFeePercent: number;
  noShowFeePercent: number;
  defaultMatchTargetPoints?: number;
  enableMatchHistoryAndStandings?: boolean;
  visibility?: ClubVisibility;
  ownerPlayerId?: string;
  timezone?: string;
  currency?: string;
}

interface CreateClubModalProps {
  open: boolean;
  onClose: () => void;
  clubs: Club[];
  players: Player[];
  activePlayer: Player;
  isSiteAdmin: boolean;
  onCreate: (data: NewClubData) => Promise<Club | null>;
  onCreated: (club: Club) => void;
}

const DEFAULT_REFERENCE_NOTE = 'Include your name & session date in transfer reference';

/** Site admin: a new club needs only a name and an owner; the rest can wait for the owner. */
export const CreateClubModal: React.FC<CreateClubModalProps> = ({
  open,
  onClose,
  clubs,
  players,
  activePlayer,
  isSiteAdmin,
  onCreate,
  onCreated,
}) => {
  const id = useId();
  const [form, setForm] = useState({
    name: '',
    description: '',
    recipient: '',
    phone: '',
    bankName: '',
    bankAccount: '',
    ownerId: clubs.some((c) => c.clubOwnerPlayerId === activePlayer.id) ? '' : activePlayer.id,
    timezone: DEFAULT_CLUB_TIMEZONE as string,
    currency: 'USD',
    freeHours: '24',
    lockHours: '4',
    latePct: '50',
    noShowPct: '100',
    visibility: 'public' as ClubVisibility,
  });
  const [errors, setErrors] = useState<{ name?: string; owner?: string; payment?: string }>({});
  const [saving, setSaving] = useState(false);
  // A mistake left behind last time is not shown again on reopening
  useEffect(() => {
    if (open) setErrors({});
  }, [open]);
  const change = (updates: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...updates }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSiteAdmin || saving) return;
    if (!form.name.trim()) {
      setErrors({ name: 'Enter a name for the club.' });
      return;
    }
    const payment: ClubPaymentDetails = {
      recipientName: form.recipient.trim(),
      phoneNumber: form.phone.trim(),
      bankName: form.bankName.trim(),
      bankAccountNumber: form.bankAccount.trim(),
      paymentNotes: DEFAULT_REFERENCE_NOTE,
    };
    // Payment details belong to the club owner: optional here, but never half-filled.
    const hasAnyPayment = Boolean(
      payment.recipientName || payment.phoneNumber || payment.bankName || payment.bankAccountNumber
    );
    const paymentError = hasAnyPayment ? validateClubPaymentDetails(payment) : undefined;
    if (paymentError) {
      setErrors({ payment: paymentError });
      return;
    }
    if (!form.ownerId) {
      setErrors({ owner: 'Choose who owns this club.' });
      return;
    }
    // One club per owner: say so instead of silently doing nothing.
    const alreadyOwned = clubs.find((c) => c.clubOwnerPlayerId === form.ownerId);
    if (alreadyOwned) {
      const ownerName = players.find((p) => p.id === form.ownerId)?.name || 'This player';
      setErrors({
        owner: `${ownerName} already owns ${alreadyOwned.name}. A player can own only one club, so pick a different owner.`,
      });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const created = await onCreate({
        name: form.name.trim(),
        description: form.description.trim(),
        paymentInfo: hasAnyPayment ? formatClubPaymentInfo(payment) : 'Payment details not set',
        ...(hasAnyPayment ? { paymentDetails: payment } : {}),
        freeCancelHours: numberOr(form.freeHours, 24),
        lockCancelHours: numberOr(form.lockHours, 4),
        lateCancelFeePercent: numberOr(form.latePct, 50),
        noShowFeePercent: numberOr(form.noShowPct, 100),
        visibility: form.visibility,
        ownerPlayerId: form.ownerId,
        timezone: form.timezone,
        currency: form.currency,
      });
      if (created) {
        change({ name: '', visibility: 'public', ownerId: '' });
        onCreated(created);
      } else {
        setErrors({
          owner: 'The club could not be created. Check that the owner does not already own a club and try again.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const text = (
    key: 'description' | 'recipient' | 'phone' | 'bankName' | 'bankAccount',
    label: string,
    placeholder?: string,
    mono = false
  ) => (
    <StyledInput
      id={`${id}-${key}`}
      label={label}
      type="text"
      value={form[key]}
      onChange={(e) => change({ [key]: e.target.value })}
      placeholder={placeholder}
      className={mono ? 'font-mono' : ''}
    />
  );
  const number = (key: 'freeHours' | 'lockHours' | 'latePct' | 'noShowPct', label: string, suffix: string) => (
    <StyledInput
      id={`${id}-${key}`}
      label={label}
      type="number"
      inputMode="numeric"
      suffixText={suffix}
      value={form[key]}
      onChange={(e) => change({ [key]: e.target.value })}
      className="font-mono no-spinner"
    />
  );

  return (
    <Modal
      isOpen={open}
      title="Create a club"
      description="A name and an owner are enough to start."
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Create club
          </Button>
        </>
      }
    >
      <StyledInput
        id={`${id}-name`}
        label="Club name"
        type="text"
        value={form.name}
        error={errors.name}
        onChange={(e) => {
          change({ name: e.target.value });
          setErrors((prev) => ({ ...prev, name: undefined }));
        }}
        placeholder="East Coast Shuttle Club"
      />
      <StyledSelect
        id={`${id}-owner`}
        label="Owner"
        value={form.ownerId}
        error={errors.owner}
        helperText="Runs the sessions, settings and money. One club each."
        onChange={(e) => {
          change({ ownerId: e.target.value });
          setErrors((prev) => ({ ...prev, owner: undefined }));
        }}
      >
        <option value="" disabled>
          Choose a player
        </option>
        {players.map((p) => {
          const owned = clubs.find((c) => c.clubOwnerPlayerId === p.id);
          return (
            <option key={p.id} value={p.id} disabled={Boolean(owned)}>
              {p.name}
              {owned ? ` (owns ${owned.name})` : ''}
            </option>
          );
        })}
      </StyledSelect>
      <VisibilityChoice value={form.visibility} onChange={(visibility) => change({ visibility })} />

      <details className="group" open={errors.payment ? true : undefined}>
        <summary className="min-h-11 flex items-center justify-between gap-3 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35">
          <span>
            <span className="block text-sm font-semibold text-slate-900 dark:text-white">More details</span>
            <span className="block text-xs text-slate-600 dark:text-slate-400">The owner can fill these in later</span>
          </span>
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <span className="group-open:hidden">Show</span>
            <span className="hidden group-open:inline">Hide</span>
          </span>
        </summary>
        <div className="space-y-4 pt-3">
          {text('description', 'When and where they play', 'Thursday evenings at East Coast Hall')}
          <FormAlertBanner variant="error" message={errors.payment} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {text('recipient', 'Pay to', 'Alex Tan')}
            {text('phone', 'PayNow number', '+65 9123 4567', true)}
            {text('bankName', 'Bank', 'DBS Bank')}
            {text('bankAccount', 'Bank account number', '018-902341-2', true)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {number('freeHours', 'Free to cancel until', 'h')}
            {number('lockHours', 'Cancel cutoff', 'h')}
            {number('latePct', 'Late cancel fee', '%')}
            {number('noShowPct', 'No-show fee', '%')}
          </div>
          <StyledSelect
            id={`${id}-zone`}
            label="Time zone"
            value={form.timezone}
            helperText="Cancel deadlines use this time zone for everyone."
            onChange={(e) => change({ timezone: e.target.value })}
          >
            {COMMON_CLUB_TIMEZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replace(/_/g, ' ')}
              </option>
            ))}
          </StyledSelect>
          <StyledSelect
            id={`${id}-currency`}
            label="Currency"
            value={form.currency}
            helperText="Fees and balances in this club show in this currency."
            onChange={(e) => change({ currency: e.target.value })}
          >
            {CLUB_CURRENCY_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </StyledSelect>
        </div>
      </details>
    </Modal>
  );
};
