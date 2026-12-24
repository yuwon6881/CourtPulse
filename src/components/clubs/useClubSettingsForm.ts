import { useState } from 'react';
import type { Club, ClubPaymentDetails, ClubVisibility } from '../../types';
import { formatClubPaymentInfo, getClubCurrencyCode, validateClubPaymentDetails } from '../../utils/badmintonLogic';
import { resolveClubTimeZone } from '../../utils/clubTime';
import { isClubMatchHistoryAndStandingsEnabled } from '../../utils/sessionFlowHelpers';
import { clubPayment } from './clubFormat';

/** Each settings row opens one of these editors; all of them save the club as a whole. */
export type ClubSettingsSection = 'about' | 'joining' | 'region' | 'cancelling' | 'ownerFree' | 'matches' | 'payment';

export interface ClubSettingsUpdates {
  name: string;
  description: string;
  paymentInfo: string;
  paymentDetails?: ClubPaymentDetails;
  freeCancelHours: number;
  lockCancelHours: number;
  lateCancelFeePercent: number;
  noShowFeePercent: number;
  excludeOwnerFromBilling?: boolean;
  enableMatchHistoryAndStandings?: boolean;
  defaultMatchTargetPoints?: number;
  timezone?: string;
  currency?: string;
}

/** Numbers stay text while they are typed, so a cleared field is a mistake to point out, not a zero. */
export interface ClubSettingsForm {
  name: string;
  description: string;
  visibility: ClubVisibility;
  timezone: string;
  currency: string;
  freeCancelHours: string;
  lockCancelHours: string;
  lateCancelPct: string;
  noShowPct: string;
  ownerPlaysFree: boolean;
  matchesEnabled: boolean;
  targetPoints: string;
  recipientName: string;
  phoneNumber: string;
  bankName: string;
  bankAccountNumber: string;
  paymentNotes: string;
}

export type ClubSettingsErrors = Partial<
  Record<
    'name' | 'freeCancelHours' | 'lockCancelHours' | 'lateCancelPct' | 'noShowPct' | 'targetPoints' | 'payment',
    string
  >
>;

function formFromClub(club: Club): ClubSettingsForm {
  const payment = clubPayment(club);
  return {
    name: club.name,
    description: club.description,
    visibility: club.visibility || 'public',
    timezone: resolveClubTimeZone(club.timezone),
    currency: getClubCurrencyCode(club),
    freeCancelHours: String(club.freeCancelHours),
    lockCancelHours: String(club.lockCancelHours),
    lateCancelPct: String(club.lateCancelFeePercent),
    noShowPct: String(club.noShowFeePercent),
    ownerPlaysFree: Boolean(club.excludeOwnerFromBilling),
    matchesEnabled: isClubMatchHistoryAndStandingsEnabled(club),
    targetPoints: String(club.defaultMatchTargetPoints ?? 21),
    recipientName: payment.recipientName,
    phoneNumber: payment.phoneNumber,
    bankName: payment.bankName,
    bankAccountNumber: payment.bankAccountNumber,
    paymentNotes: payment.paymentNotes,
  };
}

function outside(value: string, min: number, max: number): boolean {
  const n = Number(value);
  return !value.trim() || Number.isNaN(n) || n < min || n > max;
}

function validate(form: ClubSettingsForm, payment: ClubPaymentDetails): ClubSettingsErrors {
  const errors: ClubSettingsErrors = {};
  if (!form.name.trim()) errors.name = 'Enter a club name.';
  if (outside(form.freeCancelHours, 0, 168)) errors.freeCancelHours = 'Use 0 to 168 hours.';
  if (outside(form.lockCancelHours, 0, 72)) errors.lockCancelHours = 'The cancel cutoff must be 0 to 72 hours.';
  if (outside(form.lateCancelPct, 0, 100)) errors.lateCancelPct = 'Use 0 to 100%.';
  if (outside(form.noShowPct, 0, 100)) errors.noShowPct = 'Use 0 to 100%.';
  if (outside(form.targetPoints, 1, 100)) errors.targetPoints = 'Use 1 to 100 points.';
  const paymentError = validateClubPaymentDetails(payment);
  if (paymentError) errors.payment = paymentError;
  return errors;
}

/** The editor that can fix the first problem found. */
function sectionFor(errors: ClubSettingsErrors): ClubSettingsSection {
  if (errors.name) return 'about';
  if (errors.freeCancelHours || errors.lockCancelHours || errors.lateCancelPct || errors.noShowPct) return 'cancelling';
  if (errors.targetPoints) return 'matches';
  return 'payment';
}

interface UseClubSettingsFormInput {
  club: Club;
  canManage: boolean;
  onUpdateClubSettings: (clubId: string, updates: ClubSettingsUpdates) => Promise<boolean | void>;
  onUpdateClubVisibility: (clubId: string, visibility: ClubVisibility) => void;
  onSaved: () => void;
}

export function useClubSettingsForm({
  club,
  canManage,
  onUpdateClubSettings,
  onUpdateClubVisibility,
  onSaved,
}: UseClubSettingsFormInput) {
  const [section, setSection] = useState<ClubSettingsSection | null>(null);
  const [form, setForm] = useState<ClubSettingsForm>(() => formFromClub(club));
  const [errors, setErrors] = useState<ClubSettingsErrors>({});
  const [saving, setSaving] = useState(false);
  /** Set when saving one editor turned up a problem in another. */
  const [sentFromOther, setSentFromOther] = useState(false);

  const open = (next: ClubSettingsSection) => {
    setForm(formFromClub(club));
    setErrors({});
    setSentFromOther(false);
    setSection(next);
  };

  const change = (updates: Partial<ClubSettingsForm>) => {
    setForm((prev) => ({ ...prev, ...updates }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(updates)) delete next[key as keyof ClubSettingsErrors];
      if ('recipientName' in updates || 'phoneNumber' in updates || 'bankAccountNumber' in updates) delete next.payment;
      return next;
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving) return;
    const payment: ClubPaymentDetails = {
      recipientName: form.recipientName.trim(),
      phoneNumber: form.phoneNumber.trim(),
      bankName: form.bankName.trim(),
      bankAccountNumber: form.bankAccountNumber.trim(),
      paymentNotes: form.paymentNotes.trim() || 'Include your name & session date in reference',
    };
    const problems = validate(form, payment);
    if (Object.keys(problems).length > 0) {
      const target = sectionFor(problems);
      setErrors(problems);
      setSentFromOther(target !== section);
      setSection(target);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const saved = await onUpdateClubSettings(club.id, {
        name: form.name.trim() || club.name,
        description: form.description.trim() || club.description,
        paymentInfo: formatClubPaymentInfo(payment),
        paymentDetails: payment,
        freeCancelHours: Number(form.freeCancelHours) || 0,
        lockCancelHours: Number(form.lockCancelHours) || 0,
        lateCancelFeePercent: Number(form.lateCancelPct) || 0,
        noShowFeePercent: Number(form.noShowPct) || 0,
        excludeOwnerFromBilling: form.ownerPlaysFree,
        enableMatchHistoryAndStandings: form.matchesEnabled,
        defaultMatchTargetPoints: Math.max(1, Math.min(100, Math.round(Number(form.targetPoints) || 21))),
        timezone: form.timezone,
        currency: form.currency,
      });
      // A rejected save keeps the editor open (the failure is already shown to the user).
      if (saved === false) return;
      if (form.visibility !== (club.visibility || 'public')) {
        onUpdateClubVisibility(club.id, form.visibility);
      }
      setSection(null);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return { section, open, close: () => setSection(null), form, change, errors, saving, sentFromOther, save };
}

export type ClubSettingsFormState = ReturnType<typeof useClubSettingsForm>;
