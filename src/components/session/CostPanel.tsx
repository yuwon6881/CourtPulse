import React, { useState } from 'react';
import { ChevronDown, Minus, Plus, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Club, Session, SessionRsvp } from '../../types';
import { formatClubCurrency, getClubCurrencySymbol } from '../../utils/badmintonLogic';
import {
  countCourts,
  evaluateCourtBookingAdvice,
  evaluateCourtExpansion,
  formatCourtCount,
} from '../../utils/courtAdvice';
import type { SessionCostDraft } from '../../utils/sessionFlowHelpers';
import type { ActionResult } from '../../utils/walletLedger';
import { CourtSuggestion } from '../CourtSuggestion';
import { Button, IconButton } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { collapse } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';

export interface CostTotals {
  collected: number;
  paidCount: number;
  billedCount: number;
  covered: number;
  stillDue: number;
  extraDue: number;
  toRefund: number;
}

interface CostPanelProps {
  session: Session;
  club: Club;
  /** All sessions of the club: past ones teach the court advice what a court costs. */
  history: Session[];
  rsvps: SessionRsvp[];
  draft: SessionCostDraft;
  onDraft: (patch: Partial<SessionCostDraft>) => void;
  courtFee: number;
  shuttleFee: number;
  total: number;
  shuttlesAreEstimate: boolean;
  payingCount: number;
  perPlayer: number;
  isCompleted: boolean;
  totals: CostTotals | null;
  finalize: { canFinalize: boolean; reason: string | null };
  onFinalize: () => void;
  onReopen?: () => void;
  estimateDirty: boolean;
  savingEstimate: boolean;
  notice: { kind: 'ok' | 'error'; text: string } | null;
  onSaveEstimate: () => void;
  /** Books more courts for a session that may still grow. */
  onBookCourts?: (courtNumbers: string, courtFee: number) => Promise<ActionResult>;
}

const Row: React.FC<{ label: React.ReactNode; children: React.ReactNode; strong?: boolean; tone?: string }> = ({
  label,
  children,
  strong,
  tone = 'text-slate-900 dark:text-white',
}) => (
  <div className="flex items-center justify-between gap-3 min-h-9">
    <dt className={`text-xs ${strong ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}>
      {label}
    </dt>
    <dd className={`font-mono font-semibold ${strong ? 'text-lg' : 'text-sm'} ${tone}`}>{children}</dd>
  </div>
);

/** The host's money panel: what the session cost, what each player pays, and the button that bills them. */
export const CostPanel: React.FC<CostPanelProps> = ({
  session,
  club,
  history,
  rsvps,
  draft,
  onDraft,
  courtFee,
  shuttleFee,
  total,
  shuttlesAreEstimate,
  payingCount,
  perPlayer,
  isCompleted,
  totals,
  finalize,
  onFinalize,
  onReopen,
  estimateDirty,
  savingEstimate,
  notice,
  onSaveEstimate,
  onBookCourts,
}) => {
  const [editing, setEditing] = useState(false);
  const money = (amount: number) => formatClubCurrency(amount, club);
  const symbol = getClubCurrencySymbol(club);
  const withDraftCourts = { ...session, courtFee: draft.courtFee, courtNumbers: draft.courtNumbers };
  const advice =
    session.bookingStatus === 'pending'
      ? evaluateCourtBookingAdvice(withDraftCourts, rsvps, club, { history })
      : null;

  return (
    <section aria-labelledby="session-costs" className="surface p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="session-costs" className="text-base font-bold font-display text-slate-900 dark:text-white">
          Costs
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={editing}
          onClick={() => setEditing((prev) => !prev)}
          className="-mr-2"
        >
          {editing ? 'Done' : 'Edit costs'}
          <ChevronDown aria-hidden="true" className={`transition-transform ${editing ? 'rotate-180' : ''}`} />
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {editing && (
          <motion.div variants={collapse} initial="closed" animate="open" exit="closed" className="overflow-hidden -mx-1">
            <div className="grid grid-cols-2 gap-3 px-1 pb-1">
              <StyledInput
                label="Court fee"
                prefixText={symbol}
                type="number"
                inputMode="decimal"
                min={0}
                step={1}
                value={draft.courtFee}
                onChange={(e) => onDraft({ courtFee: parseFloat(e.target.value) || 0 })}
                className="font-mono"
              />
              <StyledInput
                label="Courts"
                maxLength={60}
                placeholder="Courts 3 & 4"
                value={draft.courtNumbers}
                onChange={(e) => onDraft({ courtNumbers: e.target.value })}
              />
              <StyledInput
                label="Shuttles used"
                type="number"
                inputMode="numeric"
                min={0}
                max={200}
                step={1}
                value={draft.shuttlesUsed}
                onChange={(e) => onDraft({ shuttlesUsed: parseInt(e.target.value, 10) || 0 })}
                className="font-mono"
              />
              <StyledInput
                label="Price per shuttle"
                prefixText={symbol}
                type="number"
                inputMode="decimal"
                min={0}
                step={0.5}
                value={draft.shuttleUnitCost}
                onChange={(e) => onDraft({ shuttleUnitCost: parseFloat(e.target.value) || 0 })}
                className="font-mono"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <dl className="space-y-0.5">
        <Row label="Court">{money(courtFee)}</Row>
        <div className="flex items-center justify-between gap-3 min-h-11 sm:min-h-9">
          <dt className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 min-w-0">
            <span className="mr-1">Shuttles</span>
            <IconButton
              label="One shuttle fewer"
              size="sm"
              disabled={draft.shuttlesUsed <= 0}
              onClick={() => onDraft({ shuttlesUsed: Math.max(0, draft.shuttlesUsed - 1) })}
              className="max-sm:size-10!"
            >
              <Minus />
            </IconButton>
            <span className="min-w-5 text-center font-mono text-sm font-semibold text-slate-900 dark:text-white" aria-live="polite">
              {draft.shuttlesUsed}
            </span>
            <IconButton
              label="One shuttle more"
              size="sm"
              onClick={() => onDraft({ shuttlesUsed: draft.shuttlesUsed + 1 })}
              className="max-sm:size-10!"
            >
              <Plus />
            </IconButton>
            <span className="font-mono whitespace-nowrap">at {money(draft.shuttleUnitCost)}</span>
          </dt>
          <dd className="font-mono text-sm font-semibold text-slate-900 dark:text-white">{money(shuttleFee)}</dd>
        </div>
        {shuttlesAreEstimate && (
          <p className="text-2xs text-slate-600 dark:text-slate-400 pb-1">
            Shuttle count guessed from your recent sessions. Set the real one before you finalize.
          </p>
        )}
        <div className="pt-2 mt-1.5 border-t border-slate-200/70 dark:border-white/6">
          <Row label="Total" strong>
            <NumberTicker value={total} format={money} />
          </Row>
          <p className="text-2xs text-slate-600 dark:text-slate-400">
            {payingCount} {payingCount === 1 ? 'player pays' : 'players pay'}
            {perPlayer > 0 && `, about ${money(perPlayer)} each`}
          </p>
        </div>
      </dl>

      {totals && (
        <dl className="inset-panel px-3.5 py-2">
          <Row label={`Received from ${totals.paidCount} of ${totals.billedCount}`} tone="text-emerald-700 dark:text-emerald-400">
            {money(totals.collected)}
          </Row>
          {totals.covered > 0 && <Row label="Covered by passes and credit">{money(totals.covered)}</Row>}
          {totals.stillDue > 0 && (
            <Row label="Still due" tone="text-amber-700 dark:text-amber-400">
              {money(totals.stillDue)}
            </Row>
          )}
          {totals.extraDue > 0 && (
            <Row label="Extra to collect" tone="text-amber-700 dark:text-amber-400">
              {money(totals.extraDue)}
            </Row>
          )}
          {totals.toRefund > 0 && (
            <Row label="To refund" tone="text-rose-700 dark:text-rose-400">
              {money(totals.toRefund)}
            </Row>
          )}
        </dl>
      )}

      {advice && (
        <CourtSuggestion
          advice={advice}
          club={club}
          currentFee={draft.courtFee}
          applied={
            advice.totalCost === draft.courtFee && countCourts(draft.courtNumbers) === advice.recommendedCourts
          }
          onApply={(courts, totalCost) =>
            onDraft({
              courtFee: totalCost,
              courtNumbers: countCourts(draft.courtNumbers) === courts ? draft.courtNumbers : formatCourtCount(courts),
            })
          }
        />
      )}
      {session.bookingStatus === 'booked' && !isCompleted && (
        <MoreCourts session={withDraftCourts} club={club} history={history} rsvps={rsvps} onBook={onBookCourts} />
      )}

      <div className="space-y-2.5">
        <Button
          variant={isCompleted && !estimateDirty ? 'secondary' : 'primary'}
          size="lg"
          fullWidth
          disabled={!finalize.canFinalize}
          onClick={onFinalize}
        >
          {isCompleted ? 'Recalculate split' : 'Finalize split'}
        </Button>
        {!isCompleted && estimateDirty && (
          <Button size="lg" fullWidth loading={savingEstimate} onClick={onSaveEstimate}>
            Save as estimate
          </Button>
        )}
        {isCompleted && onReopen && (
          <Button size="lg" fullWidth icon={<RotateCcw />} onClick={onReopen}>
            Reopen split
          </Button>
        )}
        {!finalize.canFinalize && finalize.reason && (
          <p className="text-2xs text-slate-600 dark:text-slate-400">{finalize.reason}</p>
        )}
        {notice && (
          <p
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`text-xs font-semibold ${
              notice.kind === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {notice.text}
          </p>
        )}
      </div>
    </section>
  );
};

interface MoreCourtsProps {
  session: Session;
  club: Club;
  history: Session[];
  rsvps: SessionRsvp[];
  onBook?: (courtNumbers: string, courtFee: number) => Promise<ActionResult>;
}

/** For a booking that can grow: says when another court is worth it and records the new booking. */
const MoreCourts: React.FC<MoreCourtsProps> = ({ session, club, history, rsvps, onBook }) => {
  const [open, setOpen] = useState(false);
  const [courts, setCourts] = useState('');
  const [fee, setFee] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expansion = evaluateCourtExpansion(session, rsvps, club, { history });
  if (!expansion.isExtendable) return null;
  const nextCourts = formatCourtCount(expansion.nextCourtCount);

  const save = async () => {
    const label = courts.trim();
    if (!label || !onBook) return;
    setSaving(true);
    setError(null);
    try {
      const result = await onBook(label, Math.max(0, Number(fee) || 0));
      if (result.ok) setOpen(false);
      else setError(result.reason || 'Could not update the booked courts. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={
        expansion.needsExpansion
          ? 'rounded-xl bg-amber-100/70 dark:bg-amber-400/10 p-3.5 space-y-3'
          : 'inset-panel p-3.5 space-y-3'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            {expansion.needsExpansion
              ? 'Time to book another court'
              : `${expansion.bookedCourts} of ${formatCourtCount(expansion.maxExtendableCourts)} booked`}
          </p>
          <p className="text-2xs text-slate-700 dark:text-slate-300 mt-0.5">
            {expansion.needsExpansion
              ? `${expansion.goingCount} players on ${formatCourtCount(expansion.bookedCourts)}. ${nextCourts} would cost about ${formatClubCurrency(expansion.suggestedCourtFee, club)}.`
              : `Room to add ${expansion.remainingCourts} more as players join.`}
          </p>
        </div>
        {!open && onBook && (
          <Button
            size="sm"
            icon={<Plus />}
            onClick={() => {
              setCourts(nextCourts);
              setFee(expansion.suggestedCourtFee);
              setError(null);
              setOpen(true);
            }}
          >
            {expansion.nextCourtCount === expansion.bookedCourts + 1 ? 'Add a court' : `Go to ${nextCourts}`}
          </Button>
        )}
      </div>
      {open && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <StyledInput
              label="Courts booked"
              maxLength={60}
              placeholder={nextCourts}
              value={courts}
              onChange={(e) => setCourts(e.target.value)}
            />
            <StyledInput
              label="New total fee"
              prefixText={getClubCurrencySymbol(club)}
              type="number"
              inputMode="decimal"
              min={0}
              step={1}
              value={fee}
              onChange={(e) => setFee(parseFloat(e.target.value) || 0)}
              className="font-mono"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="tonal" loading={saving} disabled={!courts.trim()} onClick={() => void save()}>
              Save booking
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

interface MyShareCardProps {
  total: number;
  share: number;
  /** Null when the viewer has not joined. */
  joined: boolean;
  isCompleted: boolean;
  after: string | null;
  money: (amount: number) => string;
  /** Missing when the settlement card above already offers it. */
  onPaymentDetails?: () => void;
}

/** What a player sees instead of the cost panel: the total, their share and how to pay. */
export const MyShareCard: React.FC<MyShareCardProps> = ({
  total,
  share,
  joined,
  isCompleted,
  after,
  money,
  onPaymentDetails,
}) => (
  <section aria-labelledby="session-share" className="surface p-4 sm:p-5">
    <h2 id="session-share" className="text-base font-bold font-display text-slate-900 dark:text-white">
      {joined ? 'Your share' : 'Cost'}
    </h2>
    <p className="mt-2 font-score text-4xl leading-none text-slate-900 dark:text-white">
      <NumberTicker value={joined ? share : total} format={money} className="font-score" />
    </p>
    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
      {joined
        ? `${after ? `${after}. ` : ''}The session costs ${money(total)} in total${
            isCompleted ? '.' : ' so far; shares are set after the game.'
          }`
        : isCompleted
        ? 'Total for the session.'
        : 'Split between everyone who plays.'}
    </p>
    {onPaymentDetails && (
      <Button className="mt-4" fullWidth onClick={onPaymentDetails}>
        How to pay
      </Button>
    )}
  </section>
);
