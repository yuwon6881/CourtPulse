import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { BookingStatus, Club, Session, SessionRsvp } from '../types';
import {
  checkSessionFeeInputs,
  computeSessionSplitDetails,
  evaluateFinalizeReadiness,
  formatClubCurrency,
  getClubCurrencySymbol,
  getSessionDateDisplay,
  getSessionGoingHeadcount,
} from '../utils/badmintonLogic';
import { getTimeZoneShortLabel, resolveClubTimeZone } from '../utils/clubTime';
import { ActionResult } from '../utils/walletLedger';
import { Button } from './ui/Button';
import { ChoiceChips } from './ui/ChoiceChips';
import { DateBlock } from './ui/DateBlock';
import { FormAlertBanner, StyledInput } from './ui/FormControls';
import { Modal } from './ui/Modal';
import { NumberTicker } from './ui/NumberTicker';

export interface PastUnfinalizedSessionModalProps {
  open: boolean;
  sessions: Session[];
  clubs: Club[];
  rsvps: SessionRsvp[];
  onFinalizeSession: (
    sessionId: string,
    bookingStatus: BookingStatus,
    courtFee: number,
    shuttlesUsed: number,
    shuttleUnitCost: number,
    courtNumbers: string,
    finalizeSplit: boolean,
    options?: { acknowledgeUnallocated?: boolean }
  ) => Promise<ActionResult>;
  onReviewSession: (sessionId: string) => void;
  onDismiss: () => void;
}

export const PastUnfinalizedSessionModal: React.FC<
  PastUnfinalizedSessionModalProps
> = ({
  open,
  sessions,
  clubs,
  rsvps,
  onFinalizeSession,
  onReviewSession,
  onDismiss,
}) => {
  const [selectedId, setSelectedId] = useState<string>(sessions[0]?.id ?? '');
  const [courtFee, setCourtFee] = useState<number>(0);
  const [shuttlesUsed, setShuttlesUsed] = useState<number>(0);
  const [shuttleUnitCost, setShuttleUnitCost] = useState<number>(0);
  const [ackUnallocated, setAckUnallocated] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    return sessions.find((s) => s.id === selectedId) || sessions[0];
  }, [sessions, selectedId]);

  const clubById = useMemo(() => {
    const map = new Map<string, Club>();
    for (const c of clubs) map.set(c.id, c);
    return map;
  }, [clubs]);

  const activeClub = activeSession
    ? clubById.get(activeSession.clubId) || null
    : null;

  // Keep draft inputs synced whenever the selected session changes or modal opens
  useEffect(() => {
    if (!open || !activeSession) return;
    setSelectedId(activeSession.id);
    setCourtFee(activeSession.courtFee);
    setShuttlesUsed(activeSession.shuttlesUsed);
    setShuttleUnitCost(activeSession.shuttleUnitCost);
    setAckUnallocated(false);
    setErrorMsg(null);
  }, [
    open,
    activeSession?.id,
    activeSession?.courtFee,
    activeSession?.shuttlesUsed,
    activeSession?.shuttleUnitCost,
  ]);

  const sessionRsvps = useMemo(() => {
    if (!activeSession) return [];
    return rsvps.filter((r) => r.sessionId === activeSession.id);
  }, [rsvps, activeSession]);

  const goingHeadcount = useMemo(
    () => getSessionGoingHeadcount(sessionRsvps),
    [sessionRsvps]
  );

  const feeCheck = useMemo(
    () => checkSessionFeeInputs(courtFee, shuttlesUsed, shuttleUnitCost),
    [courtFee, shuttlesUsed, shuttleUnitCost]
  );

  const splitDetails = useMemo(() => {
    if (!activeClub) return null;
    return computeSessionSplitDetails(
      feeCheck.courtFee,
      feeCheck.shuttleFee,
      sessionRsvps,
      activeClub.noShowFeePercent,
      {
        clubOwnerPlayerId: activeClub.clubOwnerPlayerId,
        excludeOwnerFromBilling: activeClub.excludeOwnerFromBilling,
      }
    );
  }, [feeCheck.courtFee, feeCheck.shuttleFee, sessionRsvps, activeClub]);

  const clubTimeZone = resolveClubTimeZone(activeClub?.timezone);
  const readiness = useMemo(() => {
    if (!activeSession) return { canFinalize: false, reason: null };
    return evaluateFinalizeReadiness(activeSession, Date.now(), clubTimeZone);
  }, [activeSession, clubTimeZone]);

  const money = (amount: number) => formatClubCurrency(amount, activeClub);

  const handleConfirmFinalize = async () => {
    if (!activeSession || submitting) return;
    setErrorMsg(null);

    if (!readiness.canFinalize) {
      setErrorMsg(
        readiness.reason || 'This session cannot be finalized yet.'
      );
      return;
    }
    if (!feeCheck.ok) {
      setErrorMsg(feeCheck.error);
      return;
    }
    if (splitDetails?.hasUnallocated && !ackUnallocated) {
      setErrorMsg(
        'Part of the cost is not charged to anyone. Tick the box to finalize anyway.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await onFinalizeSession(
        activeSession.id,
        'completed',
        feeCheck.courtFee,
        feeCheck.shuttlesUsed,
        feeCheck.shuttleUnitCost,
        activeSession.courtNumbers,
        true,
        { acknowledgeUnallocated: ackUnallocated }
      );
      if (!result.ok) {
        setErrorMsg(result.reason);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const chargedShares = useMemo(() => {
    if (!splitDetails) return [];
    return Array.from(splitDetails.splits.values())
      .map((entry) => entry.feeShare)
      .filter((amt) => amt > 0);
  }, [splitDetails]);

  const poolTotal = Number(
    (feeCheck.courtFee + feeCheck.shuttleFee).toFixed(2)
  );
  const dateInfo = activeSession
    ? getSessionDateDisplay(activeSession.sessionDate)
    : null;

  if (!activeSession || !dateInfo) return null;

  const many = sessions.length > 1;
  const symbol = getClubCurrencySymbol(activeClub);
  const inset = symbol.length > 2 ? 'pl-12!' : symbol.length > 1 ? 'pl-10!' : '';

  return (
    <Modal
      isOpen={open}
      title={many ? `${sessions.length} sessions to split` : 'Split the last session?'}
      description={many ? 'These are over, and nobody has been billed yet.' : 'It is over, and nobody has been billed yet.'}
      icon={<CalendarClock />}
      tone="warning"
      onClose={() => {
        if (!submitting) onDismiss();
      }}
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={onDismiss} className="sm:mr-auto">
            Later
          </Button>
          <Button
            variant={readiness.canFinalize ? 'secondary' : 'primary'}
            disabled={submitting}
            onClick={() => onReviewSession(activeSession.id)}
          >
            Open session
          </Button>
          {readiness.canFinalize && (
            <Button
              variant="primary"
              loading={submitting}
              disabled={!feeCheck.ok}
              onClick={() => void handleConfirmFinalize()}
            >
              Finalize split
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {many && (
          <ChoiceChips
            label="Session"
            options={sessions.map((s) => ({
              value: s.id,
              label: getSessionDateDisplay(s.sessionDate).compactLabel,
            }))}
            value={activeSession.id}
            onChange={(id) => {
              if (!submitting) setSelectedId(id);
            }}
          />
        )}

        <div className="flex items-center gap-3.5">
          <DateBlock
            weekday={dateInfo.weekdayShort}
            day={dateInfo.dayNum}
            month={dateInfo.monthShort}
            label={dateInfo.fullLabel}
          />
          <div className="min-w-0">
            <p className="font-display font-semibold text-base leading-snug text-slate-900 dark:text-white break-words">
              {activeSession.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 break-words">
              <span className="font-mono">
                {activeSession.startTime}–{activeSession.endTime}
              </span>{' '}
              {getTimeZoneShortLabel(clubTimeZone)}, {activeSession.venue}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {goingHeadcount} played{activeClub ? ` with ${activeClub.name}` : ''}
            </p>
          </div>
        </div>

        {readiness.canFinalize ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <StyledInput
                label="Court"
                containerClassName="col-span-2 sm:col-span-1"
                prefixText={symbol}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={courtFee}
                disabled={submitting}
                onChange={(e) => setCourtFee(parseFloat(e.target.value) || 0)}
                className={`font-mono ${inset}`}
              />
              <StyledInput
                label="Shuttles used"
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                step={1}
                value={shuttlesUsed}
                disabled={submitting}
                onChange={(e) => setShuttlesUsed(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="font-mono"
              />
              <StyledInput
                label="Each shuttle"
                prefixText={symbol}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={shuttleUnitCost}
                disabled={submitting}
                onChange={(e) => setShuttleUnitCost(parseFloat(e.target.value) || 0)}
                className={`font-mono ${inset}`}
              />
            </div>

            <div className="inset-panel px-4 py-3.5 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-600 dark:text-slate-400">Total</p>
                <NumberTicker
                  value={poolTotal}
                  format={money}
                  className="font-score text-4xl leading-none text-slate-900 dark:text-white"
                />
              </div>
              <p className="text-xs text-right text-slate-600 dark:text-slate-400">
                {chargedShares.length} {chargedShares.length === 1 ? 'player is' : 'players are'} billed
                {chargedShares.length > 0 && (
                  <>
                    <br />
                    <span className="font-semibold text-slate-900 dark:text-white">
                      about {money(chargedShares[0])} each
                    </span>
                  </>
                )}
              </p>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 text-pretty">
              Finalizing locks attendance and tells each player what they owe. Passes, credit and waivers are used
              first. If someone did not turn up, open the session and mark them before you finalize.
            </p>

            {feeCheck.notice && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{feeCheck.notice}</p>
            )}
            {!feeCheck.ok && (
              <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                {feeCheck.error}
              </p>
            )}
            {feeCheck.ok && splitDetails?.hasUnallocated && (
              <label className="flex items-start gap-2.5 rounded-xl bg-amber-100/80 dark:bg-amber-400/10 px-3.5 py-3 text-xs font-medium text-amber-950 dark:text-amber-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ackUnallocated}
                  onChange={(e) => setAckUnallocated(e.target.checked)}
                  className="mt-px size-4 accent-emerald-600 shrink-0"
                />
                <span>
                  Nobody pays {money(splitDetails.unallocatedAmount)} of this, because nobody billable is marked
                  present. Finalize anyway.
                </span>
              </label>
            )}
          </>
        ) : (
          <FormAlertBanner
            variant="warning"
            message={readiness.reason || 'Open the session and confirm the court booking before you finalize.'}
          />
        )}

        <FormAlertBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      </div>
    </Modal>
  );
};
