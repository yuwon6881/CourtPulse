import React, { useState } from 'react';
import { ChevronDown, Minus, Plus, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Club, Session, SessionRsvp } from '../../types';
import { describeSplitBasis, formatClubCurrency, getClubCurrencySymbol } from '../../utils/badmintonLogic';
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
import { NumberInput } from '../ui/NumberInput';
import { collapse } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';

export interface CostTotals {
  /** Money received, part payments included. */
  collected: number;
  /** Met by passes, credit and VIP. */
  covered: number;
  waived: number;
  /** The club owner's own share, which nobody collects. */
  ownShare: number;
  reported: number;
  unpaid: number;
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
  /** Who pays, for how many spots, and what one spot costs. */
  basis: { players: number; spots: number; perSpot: number };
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
  basis,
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

  // A billed session is for reading. Changing it is one step away, unless a change is already waiting.
  const settledView = totals !== null && !editing && !estimateDirty;

  return (
    <section aria-labelledby="session-costs" className="surface p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="session-costs" className="text-base font-bold font-display text-slate-900 dark:text-white">
          {totals ? 'Money' : 'Costs'}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={editing}
          onClick={() => setEditing((prev) => !prev)}
          className="-mr-2"
        >
          {editing ? 'Done' : totals ? 'Change the split' : 'Edit costs'}
          <ChevronDown aria-hidden="true" className={`transition-transform ${editing ? 'rotate-180' : ''}`} />
        </Button>
      </div>

      {totals && <Collected totals={totals} money={money} />}

      <AnimatePresence initial={false}>
        {editing && (
          <motion.div variants={collapse} initial="closed" animate="open" exit="closed" className="overflow-hidden -mx-1 mb-0">
            <div className="grid grid-cols-2 gap-3 px-1 pb-4">
              <NumberInput
                label="Court fee"
                prefixText={symbol}
                min={0}
                step={1}
                value={draft.courtFee}
                onValue={(n) => onDraft({ courtFee: n })}
              />
              <StyledInput
                label="Courts"
                maxLength={60}
                placeholder="Courts 3 & 4"
                value={draft.courtNumbers}
                onChange={(e) => onDraft({ courtNumbers: e.target.value })}
              />
              <NumberInput
                integer
                label="Shuttles used"
                min={0}
                max={200}
                step={1}
                value={draft.shuttlesUsed}
                onValue={(n) => onDraft({ shuttlesUsed: n })}
              />
              <NumberInput
                label="Price per shuttle"
                prefixText={symbol}
                min={0}
                step={0.5}
                value={draft.shuttleUnitCost}
                onValue={(n) => onDraft({ shuttleUnitCost: n })}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <dl className={totals ? 'pt-3 border-t border-slate-200/70 dark:border-white/6 mb-0' : 'space-y-0.5'}>
        <Row label="Court">{money(courtFee)}</Row>
        {settledView ? (
          <Row label={`Shuttles, ${draft.shuttlesUsed} at ${money(draft.shuttleUnitCost)}`}>{money(shuttleFee)}</Row>
        ) : (
          // The amount keeps the top line to itself, so the stepper can never run into it
          <div className="pb-1.5">
            <div className="flex items-center justify-between gap-3 min-h-9">
              <dt className="text-xs text-slate-600 dark:text-slate-400">Shuttles</dt>
              <dd className="font-mono text-sm font-semibold text-slate-900 dark:text-white">{money(shuttleFee)}</dd>
            </div>
            <dd className="flex items-center justify-between gap-3">
              <span className="text-2xs text-slate-600 dark:text-slate-400">{money(draft.shuttleUnitCost)} each</span>
              <span className="shrink-0 w-28 sm:w-24 flex items-center justify-between rounded-xl bg-slate-100 dark:bg-white/6">
                <IconButton
                  label="One shuttle fewer"
                  size="sm"
                  disabled={draft.shuttlesUsed <= 0}
                  onClick={() => onDraft({ shuttlesUsed: Math.max(0, draft.shuttlesUsed - 1) })}
                  className="max-sm:size-10!"
                >
                  <Minus />
                </IconButton>
                <span
                  className="min-w-6 text-center font-mono text-sm font-semibold text-slate-900 dark:text-white"
                  aria-live="polite"
                >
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
              </span>
            </dd>
          </div>
        )}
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
            {describeSplitBasis(basis, 'pay', money)}
          </p>
        </div>
      </dl>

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

      {!settledView && (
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
      )}
    </section>
  );
};

/** Where a billed session's money stands: what came in, then every other part of the bill. */
const Collected: React.FC<{ totals: CostTotals; money: (amount: number) => string }> = ({ totals, money }) => {
  const covered = Number((totals.covered + totals.waived).toFixed(2));
  const parts = [
    { label: 'Received', amount: totals.collected, color: 'bg-emerald-600 dark:bg-emerald-500' },
    {
      label: totals.waived > 0 ? 'Passes, credit and waived' : 'Passes and credit',
      amount: covered,
      color: 'bg-emerald-300 dark:bg-emerald-700',
    },
    { label: 'Owner’s own share', amount: totals.ownShare, color: 'bg-slate-300 dark:bg-slate-600' },
    { label: 'Reported, to confirm', amount: totals.reported, color: 'bg-blue-500 dark:bg-blue-400' },
    { label: 'Unpaid', amount: totals.unpaid, color: 'bg-amber-500 dark:bg-amber-400' },
  ].filter((part) => part.amount > 0);
  const open = Number((totals.reported + totals.unpaid).toFixed(2));
  return (
    <div className="space-y-3.5">
      <div>
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Still to collect</p>
        <NumberTicker
          value={open}
          format={money}
          className={`block mt-1.5 font-score text-4xl leading-none ${
            open > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'
          }`}
        />
      </div>
      {parts.length > 0 && (
        <div aria-hidden="true" className="h-2.5 flex gap-0.5 rounded-full overflow-hidden">
          {parts.map((part) => (
            <span
              key={part.label}
              style={{ flexGrow: part.amount }}
              className={`basis-0 min-w-1.5 rounded-xs transition-[flex-grow] duration-500 ${part.color}`}
            />
          ))}
        </div>
      )}
      <dl>
        {parts.map((part) => (
          <Row
            key={part.label}
            label={
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className={`size-2 rounded-full shrink-0 ${part.color}`} />
                {part.label}
              </span>
            }
          >
            {money(part.amount)}
          </Row>
        ))}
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
    </div>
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
            <NumberInput
              label="New total fee"
              prefixText={getClubCurrencySymbol(club)}
              min={0}
              step={1}
              value={fee}
              onValue={(n) => setFee(n)}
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
}) => {
  // Once the settlement card above names the share, this card adds the whole bill instead of repeating it
  const showsShare = joined && !(isCompleted && !onPaymentDetails);
  return (
    <section aria-labelledby="session-share" className="surface p-4 sm:p-5">
      <h2 id="session-share" className="text-base font-bold font-display text-slate-900 dark:text-white">
        {showsShare ? 'Your share' : isCompleted ? 'Session cost' : 'Cost'}
      </h2>
      <p className="mt-2 font-score text-4xl leading-none text-slate-900 dark:text-white">
        <NumberTicker value={showsShare ? share : total} format={money} className="font-score" />
      </p>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
        {showsShare
          ? `${after ? `${after}. ` : ''}The session costs ${money(total)} in total${
              isCompleted ? '.' : ' so far; shares are set after the game.'
            }`
          : isCompleted
          ? 'Split between everyone who was billed.'
          : 'Split between everyone who plays.'}
      </p>
      {onPaymentDetails && (
        <Button className="mt-4" fullWidth onClick={onPaymentDetails}>
          How to pay
        </Button>
      )}
    </section>
  );
};
